import type { APIRoute } from 'astro';
import { generateId, requireD1 } from '../../../db/client';
import { toSafeErrorResponse } from '../../../db/errors';
import { listAuditLogs } from '../../../db/repositories/users';
import { requirePermission } from '../../../security/auth';
import { jsonResponse } from '../../../security/headers';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');

  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'security:manage');

    const limitParam = Number(url.searchParams.get('limit') ?? '100');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 100;
    const logs = await listAuditLogs(db, limit);

    return jsonResponse({ logs });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
