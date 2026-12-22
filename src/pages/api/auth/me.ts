import type { APIRoute } from 'astro';
import { generateId, requireD1 } from '../../../db/client';
import { toSafeErrorResponse } from '../../../db/errors';
import { requireAuth } from '../../../security/auth';
import { jsonResponse } from '../../../security/headers';
import { getAccessibleModules } from '../../../security/rbac';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');

  try {
    const db = requireD1(locals);
    const ctx = await requireAuth(db, request);

    return jsonResponse({
      user: {
        id: ctx.userId,
        email: ctx.email,
        displayName: ctx.displayName,
        roles: ctx.roles,
        permissions: ctx.permissions,
        totpEnabled: ctx.totpEnabled,
      },
      sessionId: ctx.sessionId,
      modules: getAccessibleModules(ctx.permissions),
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
