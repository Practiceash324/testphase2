import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import {
  countActiveOwners,
  findUserById,
  getUserRolesAndPermissions,
  replaceUserRole,
} from '../../../../db/repositories/users';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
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

const RoleChangeSchema = z.object({
  userId: z.string().trim().min(4).max(100),
  roleSlug: z.enum(VALID_ROLES),
});

export const POST: APIRoute = async ({ request, locals }) => {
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

    const parsed = RoleChangeSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid role update request.');
    }

    const target = await findUserById(db, parsed.data.userId);
    if (!target) {
      throw new AppError('NOT_FOUND', 'Team member not found.', 404, true);
    }

    const targetAccess = await getUserRolesAndPermissions(db, target.id);
    const actorIsOwner = ctx.roles.includes('owner');
    const targetIsOwner = targetAccess.roles.includes('owner');

    if ((parsed.data.roleSlug === 'owner' || targetIsOwner) && !actorIsOwner) {
      throw new AppError(
        'FORBIDDEN',
        'Only an owner can assign or modify the owner role.',
        403,
        true,
      );
    }

    if (targetIsOwner && parsed.data.roleSlug !== 'owner' && target.status === 'active') {
      const ownerCount = await countActiveOwners(db);
      if (ownerCount <= 1) {
        throw new AppError(
          'LAST_OWNER_PROTECTED',
          'At least one active owner account is required.',
          409,
          true,
        );
      }
    }

    await replaceUserRole(db, target.id, parsed.data.roleSlug, ctx.userId);

    const clientIp = request.headers.get('cf-connecting-ip') ?? 'local';
    const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'team.role_changed',
      resourceType: 'admin_user',
      resourceId: target.id,
      metadata: {
        previousRole: targetAccess.roles.join(','),
        newRole: parsed.data.roleSlug,
      },
      ipHash,
    });

    return jsonResponse({ ok: true, userId: target.id, roleSlug: parsed.data.roleSlug });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
