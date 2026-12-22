import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, nowIso, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';

export const prerender = false;

const FORBIDDEN_SECRET_KEY = /secret|password|token|api_?key|private_?key|credential/i;

const UpdateSettingSchema = z.object({
  key: z.string().trim().regex(/^[a-z][a-z0-9_]*$/).max(80),
  value: z.union([z.string().max(500), z.number(), z.boolean()]),
  category: z.enum(['general', 'design', 'tracking', 'seo', 'future_lms']).optional().default('general'),
  is_public: z.boolean().optional().default(false),
});

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'settings:write');
    const settings = await db
      .prepare(`SELECT key, value_json, category, is_public, updated_at FROM site_settings ORDER BY category ASC, key ASC`)
      .all();
    return jsonResponse({ settings: settings.results });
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
    const ctx = await requirePermission(db, request, 'settings:write');

    const body = await request.json().catch(() => null);
    const parsed = UpdateSettingSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid setting value.');
    }

    if (FORBIDDEN_SECRET_KEY.test(parsed.data.key)) {
      throw new AppError(
        'SECRET_NOT_ALLOWED',
        'Secrets and API keys must be stored in Cloudflare Worker Secrets, never in site_settings.',
        400,
        true,
      );
    }

    await db
      .prepare(
        `INSERT INTO site_settings (key, value_json, category, is_public, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = excluded.value_json,
           category = excluded.category,
           is_public = excluded.is_public,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`,
      )
      .bind(
        parsed.data.key,
        JSON.stringify(parsed.data.value),
        parsed.data.category,
        parsed.data.is_public ? 1 : 0,
        ctx.userId,
        nowIso(),
      )
      .run();

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'setting.updated',
      resourceType: 'site_setting',
      resourceId: parsed.data.key,
      metadata: { category: parsed.data.category, isPublic: parsed.data.is_public },
      ipHash,
    });

    return jsonResponse({ ok: true, key: parsed.data.key });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
