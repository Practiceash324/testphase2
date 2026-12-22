import type { APIRoute } from 'astro';
import { generateId, requireD1 } from '../../../../db/client';
import { toSafeErrorResponse } from '../../../../db/errors';
import { listRecentSessions } from '../../../../db/repositories/users';
import { requirePermission } from '../../../../security/auth';
import { jsonResponse } from '../../../../security/headers';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');

  try {
    const db = requireD1(locals);
    const ctx = await requirePermission(db, request, 'security:manage');

    const limitParam = Number(url.searchParams.get('limit') ?? '50');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 50;
    const sessions = await listRecentSessions(db, limit);

    return jsonResponse({
      currentSessionId: ctx.sessionId,
      sessions,
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
