import type { APIRoute } from 'astro';
import { generateId, requireD1 } from '../../../../db/client';
import { toSafeErrorResponse } from '../../../../db/errors';
import { listAdminUsersWithRoles } from '../../../../db/repositories/users';
import { requirePermission } from '../../../../security/auth';
import { jsonResponse } from '../../../../security/headers';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');

  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'team:manage');

    const [users, rolesRes] = await Promise.all([
      listAdminUsersWithRoles(db),
      db
        .prepare(`SELECT slug, name, description FROM roles ORDER BY is_system DESC, name ASC`)
        .all<{ slug: string; name: string; description: string }>(),
    ]);

    return jsonResponse({
      users,
      availableRoles: rolesRes.results,
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
