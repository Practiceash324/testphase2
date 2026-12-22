import type { CloudflareEnvBindings } from '../../env';
import type { D1DatabaseLike } from '../../db/types';
import { AppError } from '../../db/errors';
import {
  createFormSubmission,
  findRecentDuplicateSubmission,
  getActiveFormBySlug,
  updateSubmissionNotificationStatus,
} from '../../db/repositories/forms';
import { createLead } from '../../db/repositories/leads';
import { recordNotification, writeAuditLog } from '../../db/repositories/audit';
import { hashClientIp, randomTokenBase64Url, sha256Hex } from '../../security/crypto';
import { enforceRateLimit } from '../../security/rate-limit';
import {
  contactSubmissionSchema,
  parseOrThrow,
  sanitizePlainText,
} from '../../security/validation';
import { verifyTurnstileToken } from '../../integrations/turnstile';
import { sendTransactionalEmail } from '../../integrations/email';

export interface SubmissionOutcome {
  readonly submissionId: string;
  readonly leadId: string;
  readonly duplicate: boolean;
  readonly redirectPath: string;
  readonly notificationStatus: 'sent' | 'failed' | 'skipped';
  readonly conversionToken: string | null;
}

/**
 * Orchestrate safe public form submission workflow:
 * 1. Validate & sanitize payload
 * 2. Rate limit via D1
 * 3. Verify Turnstile (enforced when secret is configured)
 * 4. Confirm active form definition exists
 * 5. Duplicate check within configured window
 * 6. Save submission + lead in D1 BEFORE sending email
 * 7. Attempt notification email; record delivery status without failing saved lead
 * 8. Return safe redirect path (zero PII in URL)
 */
export async function handlePublicFormSubmission(params: {
  db: D1DatabaseLike;
  env: Partial<CloudflareEnvBindings>;
  rawBody: unknown;
  clientIp?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<SubmissionOutcome> {
  const input = parseOrThrow(contactSubmissionSchema, params.rawBody);
  const ipHash = params.clientIp
    ? await hashClientIp(params.clientIp, params.env.SESSION_SECRET ?? 'ip-salt-dev')
    : null;

  await enforceRateLimit(params.db, {
    scope: 'form_submit',
    identifier: ipHash ?? input.email.toLowerCase(),
    maxRequests: 10,
    windowSeconds: 300,
  });

  const turnstile = await verifyTurnstileToken({
    secretKey: params.env.TURNSTILE_SECRET_KEY,
    token: input.turnstile_token,
    remoteIp: params.clientIp ?? undefined,
    fetchImpl: params.fetchImpl,
  });
  if (!turnstile.ok) {
    throw new AppError('BOT_CHECK_FAILED', 'Verification check failed. Please try again.', 403, true);
  }

  const form = await getActiveFormBySlug(params.db, input.form_slug);
  if (!form) {
    throw new AppError('FORM_NOT_FOUND', 'This form is currently unavailable.', 404, true);
  }

  const cleanName = sanitizePlainText(input.full_name);
  const cleanEmail = input.email.toLowerCase().trim();
  const cleanPhone = sanitizePlainText(input.phone);
  const cleanTopic = sanitizePlainText(input.topic);
  const cleanMessage = sanitizePlainText(input.message);

  const dedupHash = await sha256Hex(`${form.id}:${cleanEmail}:${cleanTopic}:${cleanMessage}`);
  const windowStartIso = new Date(Date.now() - form.duplicate_window_seconds * 1000).toISOString();
  const duplicate = await findRecentDuplicateSubmission(params.db, form.id, dedupHash, windowStartIso);
  if (duplicate) {
    return {
      submissionId: duplicate.id,
      leadId: '',
      duplicate: true,
      redirectPath: form.thank_you_path,
      notificationStatus: 'skipped',
      conversionToken: null,
    };
  }

  const conversionToken = randomTokenBase64Url(24);
  const conversionTokenHash = await sha256Hex(conversionToken);

  const attribution = {
    utm_source: sanitizePlainText(input.attribution?.utm_source ?? ''),
    utm_medium: sanitizePlainText(input.attribution?.utm_medium ?? ''),
    utm_campaign: sanitizePlainText(input.attribution?.utm_campaign ?? ''),
    utm_content: sanitizePlainText(input.attribution?.utm_content ?? ''),
    utm_term: sanitizePlainText(input.attribution?.utm_term ?? ''),
    landing_page: sanitizePlainText(input.attribution?.landing_page ?? ''),
    referrer: sanitizePlainText(input.attribution?.referrer ?? ''),
  };

  const submissionId = await createFormSubmission(params.db, {
    formId: form.id,
    payload: {
      full_name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      topic: cleanTopic,
      message: cleanMessage,
    },
    attribution,
    dedupHash,
    ipHash,
    consentGranted: input.consent_granted,
    conversionTokenHash,
  });

  const leadId = await createLead(params.db, {
    submissionId,
    formSlug: form.slug,
    fullName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    utmSource: attribution.utm_source,
    utmMedium: attribution.utm_medium,
    utmCampaign: attribution.utm_campaign,
    utmContent: attribution.utm_content,
    utmTerm: attribution.utm_term,
    landingPage: attribution.landing_page,
    referrer: attribution.referrer,
  });

  let recipients: string[] = [];
  try {
    const parsed = JSON.parse(form.notification_recipients_json);
    if (Array.isArray(parsed)) {
      recipients = parsed.filter((r): r is string => typeof r === 'string' && r.includes('@'));
    }
  } catch {
    recipients = [];
  }
  if (recipients.length === 0 && params.env.ADMIN_NOTIFICATION_EMAIL) {
    recipients = [params.env.ADMIN_NOTIFICATION_EMAIL];
  }

  let notificationStatus: 'sent' | 'failed' | 'skipped' = 'skipped';
  if (recipients.length > 0) {
    const mail = await sendTransactionalEmail({
      apiKey: params.env.RESEND_API_KEY,
      from: params.env.EMAIL_FROM_ADDRESS,
      to: recipients,
      replyTo: cleanEmail,
      subject: `New ${form.name} from ${cleanName}`,
      text: `Form: ${form.name}\nName: ${cleanName}\nEmail: ${cleanEmail}\nTopic: ${cleanTopic}\n\n${cleanMessage}`,
      fetchImpl: params.fetchImpl,
    });

    if (mail.status === 'skipped_unconfigured') {
      notificationStatus = 'skipped';
      await updateSubmissionNotificationStatus(params.db, submissionId, 'skipped', 0, mail.error ?? null);
    } else if (mail.ok) {
      notificationStatus = 'sent';
      await updateSubmissionNotificationStatus(params.db, submissionId, 'sent', 1, null);
      await recordNotification(params.db, {
        channel: 'email',
        eventType: 'form_submission',
        recipient: recipients.join(', '),
        relatedEntityType: 'form_submission',
        relatedEntityId: submissionId,
        status: 'sent',
        attempts: 1,
        sentAt: new Date().toISOString(),
      });
    } else {
      notificationStatus = 'failed';
      await updateSubmissionNotificationStatus(params.db, submissionId, 'failed', 1, mail.error ?? 'Unknown error');
      await recordNotification(params.db, {
        channel: 'email',
        eventType: 'form_submission',
        recipient: recipients.join(', '),
        relatedEntityType: 'form_submission',
        relatedEntityId: submissionId,
        status: 'failed',
        attempts: 1,
        lastError: mail.error ?? 'Unknown error',
      });
    }
  } else {
    await updateSubmissionNotificationStatus(params.db, submissionId, 'skipped', 0, null);
  }

  await writeAuditLog(params.db, {
    action: 'form.submitted',
    resourceType: 'form_submission',
    resourceId: submissionId,
    ipHash,
    metadata: {
      formSlug: form.slug,
      notificationStatus,
      duplicate: false,
    },
  });

  return {
    submissionId,
    leadId,
    duplicate: false,
    redirectPath: form.thank_you_path,
    notificationStatus,
    conversionToken,
  };
}
