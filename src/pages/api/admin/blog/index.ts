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

const CreatePostSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).max(120),
  title: z.string().trim().min(3).max(180),
  excerpt: z.string().max(500).optional().default(''),
  content_markdown: z.string().max(50_000).optional().default(''),
  status: z.enum(['draft', 'scheduled', 'published', 'archived']).optional().default('draft'),
  seo_title: z.string().max(160).optional().default(''),
  seo_description: z.string().max(320).optional().default(''),
  scheduled_for: z.string().max(40).nullable().optional(),
  allow_comments: z.boolean().optional().default(true),
});

const UpdatePostSchema = z.object({
  id: z.string().trim().min(3).max(100),
  title: z.string().trim().min(3).max(180).optional(),
  excerpt: z.string().max(500).optional(),
  content_markdown: z.string().max(50_000).optional(),
  status: z.enum(['draft', 'scheduled', 'published', 'archived']).optional(),
  seo_title: z.string().max(160).optional(),
  seo_description: z.string().max(320).optional(),
  scheduled_for: z.string().max(40).nullable().optional(),
  allow_comments: z.boolean().optional(),
});

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'blog:read');
    const posts = await db
      .prepare(
        `SELECT id, slug, source_type, mdx_path, title, excerpt, status,
                seo_title, seo_description, allow_comments, published_at,
                scheduled_for, created_at, updated_at
         FROM blog_posts ORDER BY updated_at DESC LIMIT 100`,
      )
      .all();
    return jsonResponse({ posts: posts.results });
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
    const ctx = await requirePermission(db, request, 'blog:write');

    const body = await request.json().catch(() => null);
    const parsed = CreatePostSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid blog post data.');
    }

    const exists = await db
      .prepare(`SELECT id FROM blog_posts WHERE slug = ? LIMIT 1`)
      .bind(parsed.data.slug)
      .first();
    if (exists) {
      throw new AppError('SLUG_EXISTS', 'A post with this slug already exists.', 409, true);
    }

    const id = generateId('post');
    const ts = nowIso();
    const publishedAt = parsed.data.status === 'published' ? ts : null;

    await db
      .prepare(
        `INSERT INTO blog_posts (
           id, slug, source_type, title, excerpt, content_markdown, status,
           author_id, seo_title, seo_description, allow_comments,
           published_at, scheduled_for, created_at, updated_at
         ) VALUES (?, ?, 'd1', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        parsed.data.slug,
        sanitizePlainText(parsed.data.title),
        sanitizePlainText(parsed.data.excerpt),
        parsed.data.content_markdown,
        parsed.data.status,
        ctx.userId,
        sanitizePlainText(parsed.data.seo_title),
        sanitizePlainText(parsed.data.seo_description),
        parsed.data.allow_comments ? 1 : 0,
        publishedAt,
        parsed.data.scheduled_for ?? null,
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
      action: 'blog.created',
      resourceType: 'blog_post',
      resourceId: id,
      metadata: { slug: parsed.data.slug, status: parsed.data.status },
      ipHash,
    });

    return jsonResponse({ ok: true, id, slug: parsed.data.slug }, 201);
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
    const ctx = await requirePermission(db, request, 'blog:write');

    const body = await request.json().catch(() => null);
    const parsed = UpdatePostSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid blog update.');
    }

    const current = await db
      .prepare(`SELECT * FROM blog_posts WHERE id = ? LIMIT 1`)
      .bind(parsed.data.id)
      .first<{
        id: string;
        source_type: string;
        title: string;
        excerpt: string;
        content_markdown: string;
        status: string;
        seo_title: string;
        seo_description: string;
        allow_comments: number;
        published_at: string | null;
        scheduled_for: string | null;
      }>();
    if (!current) {
      throw new AppError('NOT_FOUND', 'Blog post not found.', 404, true);
    }

    const nextStatus = parsed.data.status ?? current.status;
    const nextPublishedAt =
      nextStatus === 'published' && !current.published_at ? nowIso() : current.published_at;

    await db
      .prepare(
        `UPDATE blog_posts
         SET title = ?, excerpt = ?, content_markdown = ?, status = ?,
             seo_title = ?, seo_description = ?, allow_comments = ?,
             published_at = ?, scheduled_for = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        parsed.data.title ? sanitizePlainText(parsed.data.title) : current.title,
        parsed.data.excerpt !== undefined ? sanitizePlainText(parsed.data.excerpt) : current.excerpt,
        parsed.data.content_markdown ?? current.content_markdown,
        nextStatus,
        parsed.data.seo_title !== undefined ? sanitizePlainText(parsed.data.seo_title) : current.seo_title,
        parsed.data.seo_description !== undefined
          ? sanitizePlainText(parsed.data.seo_description)
          : current.seo_description,
        parsed.data.allow_comments !== undefined
          ? parsed.data.allow_comments
            ? 1
            : 0
          : current.allow_comments,
        nextPublishedAt,
        parsed.data.scheduled_for === undefined ? current.scheduled_for : parsed.data.scheduled_for,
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
      action: 'blog.updated',
      resourceType: 'blog_post',
      resourceId: current.id,
      metadata: { status: nextStatus, sourceType: current.source_type },
      ipHash,
    });

    return jsonResponse({ ok: true, id: current.id, status: nextStatus });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
