import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getOptionalR2, getRuntimeEnv, nowIso, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import { buildR2ObjectKey, sanitizeFilename } from '../../../../integrations/r2-storage';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';
import { sanitizePlainText } from '../../../../security/validation';

export const prerender = false;

const RegisterMediaSchema = z.object({
  filename: z.string().trim().min(1).max(160),
  contentType: z.enum([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/svg+xml',
    'application/pdf',
  ]),
  byteSize: z.number().int().min(1).max(10 * 1024 * 1024),
  visibility: z.enum(['public', 'private']).optional().default('public'),
  altText: z.string().max(240).optional().default(''),
  caption: z.string().max(400).optional().default(''),
});

const UpdateMediaSchema = z.object({
  id: z.string().trim().min(3).max(100),
  altText: z.string().max(240).optional(),
  caption: z.string().max(400).optional(),
  visibility: z.enum(['public', 'private']).optional(),
});

export const GET: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'media:read');

    const query = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
    const assets = query
      ? await db
          .prepare(
            `SELECT * FROM media_assets
             WHERE LOWER(original_filename) LIKE ? OR LOWER(alt_text) LIKE ?
             ORDER BY created_at DESC LIMIT 100`,
          )
          .bind(`%${query}%`, `%${query}%`)
          .all()
      : await db.prepare(`SELECT * FROM media_assets ORDER BY created_at DESC LIMIT 100`).all();

    return jsonResponse({
      assets: assets.results,
      r2Configured: Boolean(getOptionalR2(locals)),
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    verifySameOriginCsrf(request);
    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'media:write');

    const body = await request.json().catch(() => null);
    const parsed = RegisterMediaSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid media metadata.');
    }

    const safeName = sanitizeFilename(parsed.data.filename);
    const objectKey = buildR2ObjectKey(parsed.data.visibility, safeName);
    const id = generateId('med');
    const ts = nowIso();

    await db
      .prepare(
        `INSERT INTO media_assets (
           id, object_key, original_filename, content_type, byte_size,
           visibility, alt_text, caption, uploaded_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        objectKey,
        safeName,
        parsed.data.contentType,
        parsed.data.byteSize,
        parsed.data.visibility,
        sanitizePlainText(parsed.data.altText),
        sanitizePlainText(parsed.data.caption),
        ctx.userId,
        ts,
        ts,
      )
      .run();

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'media.registered',
      resourceType: 'media_asset',
      resourceId: id,
      metadata: { visibility: parsed.data.visibility, contentType: parsed.data.contentType },
      ipHash,
    });

    return jsonResponse(
      {
        ok: true,
        id,
        objectKey,
        r2Configured: Boolean(getOptionalR2(locals)),
      },
      201,
    );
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
    const ctx = await requirePermission(db, request, 'media:write');

    const body = await request.json().catch(() => null);
    const parsed = UpdateMediaSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError('Invalid media metadata update.');
    }

    const current = await db
      .prepare(`SELECT id, alt_text, caption, visibility FROM media_assets WHERE id = ? LIMIT 1`)
      .bind(parsed.data.id)
      .first<{ id: string; alt_text: string; caption: string; visibility: string }>();
    if (!current) {
      throw new AppError('NOT_FOUND', 'Media asset not found.', 404, true);
    }

    await db
      .prepare(`UPDATE media_assets SET alt_text = ?, caption = ?, visibility = ?, updated_at = ? WHERE id = ?`)
      .bind(
        parsed.data.altText !== undefined ? sanitizePlainText(parsed.data.altText) : current.alt_text,
        parsed.data.caption !== undefined ? sanitizePlainText(parsed.data.caption) : current.caption,
        parsed.data.visibility ?? current.visibility,
        nowIso(),
        current.id,
      )
      .run();

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'media.updated',
      resourceType: 'media_asset',
      resourceId: current.id,
      metadata: { visibility: parsed.data.visibility ?? current.visibility },
      ipHash,
    });

    return jsonResponse({ ok: true, id: current.id });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
