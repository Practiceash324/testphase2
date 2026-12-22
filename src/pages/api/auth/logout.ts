import type { APIRoute } from 'astro';
import { generateId, getRuntimeEnv, requireD1 } from '../../../db/client';
import { toSafeErrorResponse } from '../../../db/errors';
import { writeAuditLog } from '../../../db/repositories/audit';
import { revokeSessionById } from '../../../db/repositories/users';
import {
  buildClearSessionCookie,
  getAuthenticatedContext,
  verifySameOriginCsrf,
} from '../../../security/auth';
import { hashClientIp } from '../../../security/crypto';
import { jsonResponse } from '../../../security/headers';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');

  try {
    verifySameOriginCsrf(request);

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await getAuthenticatedContext(db, request);

    if (ctx) {
      await revokeSessionById(db, ctx.sessionId);
      const clientIp = request.headers.get('cf-connecting-ip') ?? 'local';
      const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');
      await writeAuditLog(db, {
        actorUserId: ctx.userId,
        action: 'auth.logout',
        resourceType: 'session',
        resourceId: ctx.sessionId,
        metadata: {},
        ipHash,
      });
    }

    const isSecure =
      url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';

    return jsonResponse({ ok: true }, 200, {
      'set-cookie': buildClearSessionCookie(isSecure),
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
