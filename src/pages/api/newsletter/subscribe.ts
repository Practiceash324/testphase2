import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, requireD1 } from '../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../db/errors';
import { writeAuditLog } from '../../../db/repositories/audit';
import { upsertNewsletterSubscriber } from '../../../db/repositories/leads';
import { hashClientIp, randomTokenBase64Url, sha256Hex } from '../../../security/crypto';
import { jsonResponse } from '../../../security/headers';
import { enforceRateLimit } from '../../../security/rate-limit';
import { sanitizePlainText } from '../../../security/validation';
import { createFormSubmission, getActiveFormBySlug } from '../../../db/repositories/forms';

export const prerender = false;

const NewsletterSchema = z.object({
  email: z.email('Please enter a valid email address.').max(200),
  consent_granted: z.literal(true, {
    message: 'Please confirm you agree to receive email updates.',
  }),
  source_page: z.string().max(240).optional(),
  attribution: z
    .object({
      utm_source: z.string().max(120).optional(),
      utm_medium: z.string().max(120).optional(),
      utm_campaign: z.string().max(120).optional(),
    })
    .optional(),
});

export const POST: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');

  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'Expected application/json body.', 415, true);
    }

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError('Invalid JSON request body.');
    }

    const parsed = NewsletterSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid signup request.');
    }

    const email = parsed.data.email.toLowerCase().trim();
    const clientIp =
      request.headers.get('cf-connecting-ip') ??
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      'local';
    const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');

    await enforceRateLimit(db, {
      scope: 'newsletter_subscribe',
      identifier: ipHash.slice(0, 32),
      maxRequests: 8,
      windowSeconds: 900,
    });

    const sourcePage = sanitizePlainText(parsed.data.source_page ?? '/');
    const utmSource = sanitizePlainText(parsed.data.attribution?.utm_source ?? '');
    const utmMedium = sanitizePlainText(parsed.data.attribution?.utm_medium ?? '');
    const utmCampaign = sanitizePlainText(parsed.data.attribution?.utm_campaign ?? '');

    await upsertNewsletterSubscriber(db, {
      email,
      sourcePage,
      utmSource,
      utmMedium,
      utmCampaign,
      consentAt: new Date().toISOString(),
    });

    // Record server-verified conversion token if newsletter form exists in D1
    let conversionToken: string | null = null;
    const form = await getActiveFormBySlug(db, 'newsletter');
    if (form) {
      conversionToken = randomTokenBase64Url(24);
      const tokenHash = await sha256Hex(conversionToken);
      await createFormSubmission(db, {
        formId: form.id,
        payload: { email, source_page: sourcePage },
        attribution: {
          utm_source: utmSource,
          utm_medium: utmMedium,
          utm_campaign: utmCampaign,
        },
        dedupHash: await sha256Hex(`newsletter:${email}:${sourcePage}`),
        ipHash,
        consentGranted: true,
        conversionTokenHash: tokenHash,
      });
    }

    await writeAuditLog(db, {
      action: 'newsletter.subscribed',
      resourceType: 'newsletter_subscriber',
      resourceId: null,
      ipHash,
      metadata: { sourcePage, utmSource },
    });

    const isSecure =
      url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';

    return jsonResponse(
      {
        ok: true,
        redirectPath: '/thank-you/newsletter/',
        requestId,
      },
      201,
      conversionToken
        ? {
            'set-cookie': `am_conv_once=${conversionToken}; Path=/thank-you/; Max-Age=300; HttpOnly; SameSite=Lax${isSecure ? '; Secure' : ''}`,
          }
        : undefined,
    );
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
