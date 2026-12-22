import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import {
  countActiveOwners,
  findUserById,
  getUserRolesAndPermissions,
  revokeAllUserSessions,
  updateUserStatus,
} from '../../../../db/repositories/users';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';

export const prerender = false;

const StatusSchema = z.object({
  userId: z.string().trim().min(4).max(100),
  status: z.enum(['active', 'suspended', 'deactivated']),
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

    const parsed = StatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid account status update.');
    }

    const target = await findUserById(db, parsed.data.userId);
    if (!target) {
      throw new AppError('NOT_FOUND', 'Team member not found.', 404, true);
    }

    const targetAccess = await getUserRolesAndPermissions(db, target.id);
    const actorIsOwner = ctx.roles.includes('owner');
    const targetIsOwner = targetAccess.roles.includes('owner');

    if (targetIsOwner && !actorIsOwner) {
      throw new AppError(
        'FORBIDDEN',
        'Only an owner can modify the status of an owner account.',
        403,
        true,
      );
    }

    if (targetIsOwner && parsed.data.status !== 'active' && target.status === 'active') {
      const ownerCount = await countActiveOwners(db);
      if (ownerCount <= 1) {
        throw new AppError(
          'LAST_OWNER_PROTECTED',
          'At least one active owner account must remain active.',
          409,
          true,
        );
      }
    }

    await updateUserStatus(db, target.id, parsed.data.status);

    let sessionsRevoked = false;
    if (parsed.data.status === 'suspended' || parsed.data.status === 'deactivated') {
      await revokeAllUserSessions(db, target.id);
      sessionsRevoked = true;
    }

    const clientIp = request.headers.get('cf-connecting-ip') ?? 'local';
    const ipHash = await hashClientIp(clientIp, env.SESSION_SECRET ?? 'ip-salt');
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'team.status_changed',
      resourceType: 'admin_user',
      resourceId: target.id,
      metadata: {
        previousStatus: target.status,
        newStatus: parsed.data.status,
        sessionsRevoked,
      },
      ipHash,
    });

    return jsonResponse({
      ok: true,
      userId: target.id,
      status: parsed.data.status,
      sessionsRevoked,
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
