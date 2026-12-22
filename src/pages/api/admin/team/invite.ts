import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { recordNotification, writeAuditLog } from '../../../../db/repositories/audit';
import {
  createOrInviteAdminUser,
  findUserByEmail,
} from '../../../../db/repositories/users';
import { sendTransactionalEmail } from '../../../../integrations/email';
import {
  createAuthChallenge,
  requirePermission,
  verifySameOriginCsrf,
} from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';

export const prerender = false;

const VALID_ROLES = [
  'owner',
  'admin',
  'editor',
  'lead_manager',
  'moderator',
  'analyst',
] as const;

const InviteSchema = z.object({
  email: z.email('Please provide a valid email address.').max(200),
  displayName: z.string().trim().min(2, 'Display name is required.').max(100),
  roleSlug: z.enum(VALID_ROLES),
});

export const POST: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');

  try {
    verifySameOriginCsrf(request);

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'team:manage');

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError('Invalid JSON request body.');
    }

    const parsed = InviteSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Please check the invitation details.', {
        form: parsed.error.issues.map((i) => i.message),
      });
    }

    const isOwner = ctx.roles.includes('owner');
    if (parsed.data.roleSlug === 'owner' && !isOwner) {
      throw new AppError(
        'FORBIDDEN',
        'Only an owner can invite another owner.',
        403,
        true,
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await findUserByEmail(db, email);
    if (existing) {
      throw new AppError(
        'EMAIL_EXISTS',
        'An admin account with this email already exists.',
        409,
        true,
      );
    }

    const created = await createOrInviteAdminUser(db, {
      email,
      displayName: parsed.data.displayName,
      roleSlug: parsed.data.roleSlug,
      status: 'invited',
      assignedBy: ctx.userId,
    });

    const challenge = await createAuthChallenge(db, {
      userId: created.userId,
      email,
      purpose: 'invite',
      ttlSeconds: 60 * 60 * 24, // 24h invite validity
    });

    const baseUrl = (env.SITE_URL?.trim() || url.origin).replace(/\/$/, '');
    const inviteUrl = `${baseUrl}/admin/login/?token=${encodeURIComponent(challenge.rawToken)}`;

    // Keep user record even if email provider is unconfigured or temporarily failing
    const emailResult = await sendTransactionalEmail({
      apiKey: env.RESEND_API_KEY,
      from: env.EMAIL_FROM_ADDRESS,
      to: [email],
      subject: 'Invitation to Ashish Mishra Admin Dashboard',
      text: [
        `Hello ${parsed.data.displayName},`,
        '',
        `You have been invited as "${parsed.data.roleSlug.replace('_', ' ')}" by ${ctx.displayName}.`,
        'Use this one-time link to activate your account (expires in 24 hours):',
        inviteUrl,
      ].join('\n'),
    });

    await recordNotification(db, {
      channel: 'email',
      eventType: 'admin_invite',
      recipient: email,
      relatedEntityType: 'admin_user',
      relatedEntityId: created.userId,
      status:
        emailResult.status === 'sent'
          ? 'sent'
          : emailResult.status === 'failed'
            ? 'failed'
            : 'pending',
      attempts: emailResult.status === 'skipped_unconfigured' ? 0 : 1,
      lastError: emailResult.error ?? null,
      sentAt: emailResult.status === 'sent' ? new Date().toISOString() : null,
    });

    const clientIp = request.headers.get('cf-connecting-ip') ?? 'local';
    const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'team.user_invited',
      resourceType: 'admin_user',
      resourceId: created.userId,
      metadata: {
        roleSlug: parsed.data.roleSlug,
        emailStatus: emailResult.status,
      },
      ipHash,
    });

    return jsonResponse(
      {
        ok: true,
        userId: created.userId,
        emailStatus: emailResult.status,
        message:
          emailResult.status === 'sent'
            ? 'Invitation created and email sent.'
            : 'User account created with invited status. Email delivery is not configured or failed; send a fresh link after configuring email.',
      },
      201,
    );
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
