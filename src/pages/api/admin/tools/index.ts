import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, nowIso, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';
import { sanitizePlainText } from '../../../../security/validation';

export const prerender = false;

const UpdateToolSchema = z.object({
  slug: z.string().trim().min(2).max(80),
  enabled: z.boolean().optional(),
  description: z.string().max(400).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
});

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'tools:write');
    const tools = await db.prepare(`SELECT * FROM tools_config ORDER BY sort_order ASC`).all();
    return jsonResponse({ tools: tools.results });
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
    const ctx = await requirePermission(db, request, 'tools:write');

    const body = await request.json().catch(() => null);
    const parsed = UpdateToolSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid tool configuration update.');
    }

    const current = await db
      .prepare(`SELECT slug, enabled, description, category, sort_order FROM tools_config WHERE slug = ? LIMIT 1`)
      .bind(parsed.data.slug)
      .first<{
        slug: string;
        enabled: number;
        description: string;
        category: string;
        sort_order: number;
      }>();
    if (!current) {
      throw new AppError('NOT_FOUND', 'Tool configuration not found.', 404, true);
    }

    await db
      .prepare(
        `UPDATE tools_config
         SET enabled = ?, description = ?, category = ?, sort_order = ?, updated_at = ?
         WHERE slug = ?`,
      )
      .bind(
        parsed.data.enabled !== undefined ? (parsed.data.enabled ? 1 : 0) : current.enabled,
        parsed.data.description !== undefined ? sanitizePlainText(parsed.data.description) : current.description,
        parsed.data.category ? sanitizePlainText(parsed.data.category) : current.category,
        parsed.data.sort_order ?? current.sort_order,
        nowIso(),
        current.slug,
      )
      .run();

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'tool.updated',
      resourceType: 'tools_config',
      resourceId: current.slug,
      metadata: { enabled: parsed.data.enabled ?? Boolean(current.enabled) },
      ipHash,
    });

    return jsonResponse({ ok: true, slug: current.slug });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
