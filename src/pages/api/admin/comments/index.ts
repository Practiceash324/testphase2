import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, nowIso, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';

export const prerender = false;

const ModerateSchema = z.object({
  commentId: z.string().trim().min(3).max(100),
  status: z.enum(['pending', 'approved', 'rejected', 'spam']),
});

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'comments:moderate');
    const res = await db
      .prepare(
        `SELECT c.id, c.post_id, bp.title AS post_title, c.author_name,
                c.body, c.status, c.moderated_at, c.created_at
         FROM comments c
         LEFT JOIN blog_posts bp ON bp.id = c.post_id
         ORDER BY c.created_at DESC
         LIMIT 100`,
      )
      .all();
    return jsonResponse({ comments: res.results });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};

export const PATCH: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    verifySameOriginCsrf(request);
    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'comments:moderate');

    const body = await request.json().catch(() => null);
    const parsed = ModerateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid moderation request.');
    }

    const exists = await db
      .prepare(`SELECT id FROM comments WHERE id = ? LIMIT 1`)
      .bind(parsed.data.commentId)
      .first();
    if (!exists) {
      throw new AppError('NOT_FOUND', 'Comment not found.', 404, true);
    }

    await db
      .prepare(`UPDATE comments SET status = ?, moderated_by = ?, moderated_at = ? WHERE id = ?`)
      .bind(parsed.data.status, ctx.userId, nowIso(), parsed.data.commentId)
      .run();

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'comment.moderated',
      resourceType: 'comment',
      resourceId: parsed.data.commentId,
      metadata: { status: parsed.data.status },
      ipHash,
    });

    return jsonResponse({ ok: true, commentId: parsed.data.commentId, status: parsed.data.status });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
