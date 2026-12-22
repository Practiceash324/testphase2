import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, requireD1 } from '../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../db/errors';
import { writeAuditLog } from '../../../db/repositories/audit';
import {
  findUserByEmail,
  findUserById,
  getUserRolesAndPermissions,
  getUserTotpSecret,
  updateUserStatus,
} from '../../../db/repositories/users';
import {
  buildSessionCookie,
  consumeAuthChallenge,
  createSession,
  verifySameOriginCsrf,
} from '../../../security/auth';
import { hashClientIp, sha256Hex } from '../../../security/crypto';
import { jsonResponse } from '../../../security/headers';
import { getAccessibleModules } from '../../../security/rbac';
import { enforceRateLimit } from '../../../security/rate-limit';
import { verifyTotpCode } from '../../../security/totp';

export const prerender = false;

const VerifySchema = z.object({
  token: z.string().trim().min(20, 'Invalid sign-in token.').max(256),
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a 6-digit authenticator code.')
    .optional(),
});

export const POST: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');

  try {
    verifySameOriginCsrf(request);

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);

    const clientIp = request.headers.get('cf-connecting-ip') ?? 'local';
    const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');

    await enforceRateLimit(db, {
      scope: 'auth_verify_ip',
      identifier: ipHash.slice(0, 32),
      maxRequests: 12,
      windowSeconds: 900,
    });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError('Invalid JSON request body.');
    }

    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Please provide a valid sign-in token.', {
        token: parsed.error.issues.map((i) => i.message),
      });
    }

    // Peek challenge first so a mistyped TOTP code does not consume a valid link
    const tokenHash = await sha256Hex(parsed.data.token);
    const nowIso = new Date().toISOString();
    const peek = await db
      .prepare(
        `SELECT id, user_id, email, purpose, expires_at, consumed_at
         FROM auth_challenges
         WHERE token_hash = ?
         LIMIT 1`,
      )
      .bind(tokenHash)
      .first<{
        id: string;
        user_id: string | null;
        email: string;
        purpose: string;
        expires_at: string;
        consumed_at: string | null;
      }>();

    if (
      !peek ||
      peek.consumed_at ||
      peek.expires_at <= nowIso ||
      (peek.purpose !== 'magic_link' && peek.purpose !== 'invite')
    ) {
      throw new AppError(
        'INVALID_TOKEN',
        'This sign-in link is invalid or has expired. Request a new link.',
        401,
        true,
      );
    }

    const user = peek.user_id
      ? await findUserById(db, peek.user_id)
      : await findUserByEmail(db, peek.email);

    if (!user || user.status === 'suspended' || user.status === 'deactivated') {
      throw new AppError('ACCOUNT_UNAVAILABLE', 'This account cannot sign in.', 403, true);
    }

    if (user.totp_enabled === 1) {
      const secret = await getUserTotpSecret(db, user.id);
      if (secret) {
        if (!parsed.data.totpCode) {
          return jsonResponse(
            {
              error: 'TOTP_REQUIRED',
              message: 'Enter the 6-digit code from your authenticator app to finish signing in.',
              totpRequired: true,
            },
            401,
          );
        }
        const ok = await verifyTotpCode(secret, parsed.data.totpCode);
        if (!ok) {
          await writeAuditLog(db, {
            actorUserId: user.id,
            action: 'auth.totp_failed',
            resourceType: 'admin_user',
            resourceId: user.id,
            metadata: {},
            ipHash,
          });
          throw new AppError('INVALID_TOTP', 'The 6-digit verification code was incorrect.', 401, true);
        }
      }
    }

    // Atomically consume the single-use challenge before creating the session
    const consumed = await consumeAuthChallenge(db, parsed.data.token, ['magic_link', 'invite']);
    if (!consumed) {
      throw new AppError(
        'INVALID_TOKEN',
        'This sign-in link has already been used. Request a new link.',
        401,
        true,
      );
    }

    if (user.status === 'invited') {
      await updateUserStatus(db, user.id, 'active');
    }

    const session = await createSession(db, {
      userId: user.id,
      ipHash,
      userAgent: request.headers.get('user-agent'),
    });

    const { roles, permissions } = await getUserRolesAndPermissions(db, user.id);

    await writeAuditLog(db, {
      actorUserId: user.id,
      action: 'auth.login_succeeded',
      resourceType: 'session',
      resourceId: session.sessionId,
      metadata: { method: consumed.purpose },
      ipHash,
    });

    const isSecure =
      url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';

    return jsonResponse(
      {
        ok: true,
        user: {
          id: user.id,
          email: user.email,
          displayName: user.display_name,
          roles,
          permissions,
          totpEnabled: user.totp_enabled === 1,
        },
        modules: getAccessibleModules(permissions),
        expiresAt: session.expiresAt,
      },
      200,
      {
        'set-cookie': buildSessionCookie(session.rawToken, isSecure),
      },
    );
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
