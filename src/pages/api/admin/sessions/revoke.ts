import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, requireD1 } from '../../../../db/client';
import { toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import {
  revokeAllUserSessions,
  revokeSessionById,
} from '../../../../db/repositories/users';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';

export const prerender = false;

const RevokeSchema = z
  .object({
    sessionId: z.string().trim().min(4).max(100).optional(),
    userId: z.string().trim().min(4).max(100).optional(),
  })
  .refine((v) => Boolean(v.sessionId || v.userId), {
    message: 'Provide either sessionId or userId to revoke.',
  });

export const POST: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');

  try {
    verifySameOriginCsrf(request);

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'security:manage');

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ValidationError('Invalid JSON request body.');
    }

    const parsed = RevokeSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Provide either sessionId or userId to revoke.');
    }

    if (parsed.data.sessionId) {
      await revokeSessionById(db, parsed.data.sessionId);
    } else if (parsed.data.userId) {
      await revokeAllUserSessions(db, parsed.data.userId);
    }

    const clientIp = request.headers.get('cf-connecting-ip') ?? 'local';
    const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: parsed.data.sessionId ? 'security.session_revoked' : 'security.user_sessions_revoked',
      resourceType: parsed.data.sessionId ? 'session' : 'admin_user',
      resourceId: parsed.data.sessionId ?? parsed.data.userId ?? null,
      metadata: {},
      ipHash,
    });

    return jsonResponse({ ok: true });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
