import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, requireD1 } from '../../../db/client';
import { toSafeErrorResponse, ValidationError } from '../../../db/errors';
import { recordNotification, writeAuditLog } from '../../../db/repositories/audit';
import {
  countActiveOwners,
  createOrInviteAdminUser,
  findUserByEmail,
} from '../../../db/repositories/users';
import { sendTransactionalEmail } from '../../../integrations/email';
import { createAuthChallenge, verifySameOriginCsrf } from '../../../security/auth';
import { hashClientIp, sha256Hex, timingSafeEqual } from '../../../security/crypto';
import { jsonResponse } from '../../../security/headers';
import { enforceRateLimit } from '../../../security/rate-limit';

export const prerender = false;

const RequestLinkSchema = z.object({
  email: z.email('Please enter a valid email address.').max(200),
  displayName: z.string().trim().min(2).max(100).optional(),
  bootstrapToken: z.string().min(16).max(200).optional(),
});

const GENERIC_SUCCESS_MESSAGE =
  'If an active or invited admin account matches that email, a one-time sign-in link has been sent.';

export const POST: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');

  try {
    verifySameOriginCsrf(request);

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError('Invalid JSON request body.');
    }

    const parsed = RequestLinkSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Please enter a valid email address.', {
        email: parsed.error.issues.map((i) => i.message),
      });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const clientIp = request.headers.get('cf-connecting-ip') ?? 'local';
    const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');
    const emailHash = await sha256Hex(email);

    await enforceRateLimit(db, {
      scope: 'auth_link_ip',
      identifier: ipHash.slice(0, 32),
      maxRequests: 8,
      windowSeconds: 900,
    });
    await enforceRateLimit(db, {
      scope: 'auth_link_email',
      identifier: emailHash.slice(0, 32),
      maxRequests: 4,
      windowSeconds: 900,
    });

    let user = await findUserByEmail(db, email);
    let isBootstrapInvite = false;

    // One-time initial owner bootstrap only when zero active owners exist AND env secret matches
    if (!user && parsed.data.bootstrapToken) {
      const configuredSecret = env.ADMIN_BOOTSTRAP_TOKEN?.trim() ?? '';
      const activeOwners = await countActiveOwners(db);
      if (
        activeOwners === 0 &&
        configuredSecret.length >= 16 &&
        timingSafeEqual(parsed.data.bootstrapToken, configuredSecret)
      ) {
        const created = await createOrInviteAdminUser(db, {
          email,
          displayName: parsed.data.displayName ?? 'Platform Owner',
          roleSlug: 'owner',
          status: 'invited',
          assignedBy: null,
        });
        user = await findUserByEmail(db, email);
        isBootstrapInvite = true;
        await writeAuditLog(db, {
          actorUserId: created.userId,
          action: 'auth.owner_bootstrap_initiated',
          resourceType: 'admin_user',
          resourceId: created.userId,
          metadata: { email },
          ipHash,
        });
      }
    }

    if (user && (user.status === 'active' || user.status === 'invited')) {
      const purpose = user.status === 'invited' || isBootstrapInvite ? 'invite' : 'magic_link';
      const challenge = await createAuthChallenge(db, {
        userId: user.id,
        email: user.email,
        purpose,
      });

      const baseUrl = (env.SITE_URL?.trim() || url.origin).replace(/\/$/, '');
      const verifyUrl = `${baseUrl}/admin/login/?token=${encodeURIComponent(challenge.rawToken)}`;

      const emailResult = await sendTransactionalEmail({
        apiKey: env.RESEND_API_KEY,
        from: env.EMAIL_FROM_ADDRESS,
        to: [user.email],
        subject:
          purpose === 'invite'
            ? 'Your invite to Ashish Mishra Admin'
            : 'Your one-time sign-in link',
        text: [
          `Hello ${user.display_name},`,
          '',
          purpose === 'invite'
            ? 'Use this one-time link to activate and sign in to the admin dashboard:'
            : 'Use this one-time link to sign in to the admin dashboard:',
          verifyUrl,
          '',
          'This link expires in 15 minutes and can only be used once.',
          'If you did not request this link, you can safely ignore this email.',
        ].join('\n'),
      });

      await recordNotification(db, {
        channel: 'email',
        eventType: purpose === 'invite' ? 'admin_invite' : 'admin_magic_link',
        recipient: user.email,
        relatedEntityType: 'admin_user',
        relatedEntityId: user.id,
        status: emailResult.status === 'sent' ? 'sent' : emailResult.status === 'failed' ? 'failed' : 'pending',
        attempts: emailResult.status === 'skipped_unconfigured' ? 0 : 1,
        lastError: emailResult.error ?? null,
        sentAt: emailResult.status === 'sent' ? new Date().toISOString() : null,
      });

      await writeAuditLog(db, {
        actorUserId: user.id,
        action: purpose === 'invite' ? 'auth.invite_link_requested' : 'auth.magic_link_requested',
        resourceType: 'auth_challenge',
        resourceId: challenge.challengeId,
        metadata: { emailStatus: emailResult.status },
        ipHash,
      });
    } else {
      await writeAuditLog(db, {
        actorUserId: null,
        action: 'auth.magic_link_ignored',
        resourceType: 'auth_challenge',
        resourceId: null,
        metadata: { reason: user ? 'inactive_user' : 'unknown_email' },
        ipHash,
      });
    }

    return jsonResponse({
      ok: true,
      message: GENERIC_SUCCESS_MESSAGE,
      emailConfigured: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM_ADDRESS),
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
