import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, nowIso, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { hasPermission } from '../../../../security/rbac';
import { jsonResponse } from '../../../../security/headers';
import { sanitizePlainText } from '../../../../security/validation';

export const prerender = false;

const SectionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  type: z.string().trim().min(1).max(60),
  visible: z.boolean(),
  designLocked: z.boolean().optional().default(false),
  contentLocked: z.boolean().optional().default(false),
  heading: z.string().max(240).optional().default(''),
  body: z.string().max(4000).optional().default(''),
  variant: z.string().max(60).optional().default('default'),
});

const UpdatePageSchema = z.object({
  id: z.string().trim().min(2).max(100),
  restoreDefaults: z.boolean().optional(),
  seo_title: z.string().max(160).optional(),
  seo_description: z.string().max(320).optional(),
  noindex: z.boolean().optional(),
  sections: z.array(SectionSchema).max(30).optional(),
});

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'pages:write');
    const pages = await db
      .prepare(`SELECT id, slug, title, seo_title, seo_description, noindex, sections_json, status, updated_at FROM pages ORDER BY slug ASC`)
      .all();
    return jsonResponse({ pages: pages.results });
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
    const ctx = await requirePermission(db, request, 'pages:write');

    const body = await request.json().catch(() => null);
    const parsed = UpdatePageSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid page update.');
    }

    const page = await db
      .prepare(`SELECT * FROM pages WHERE id = ? LIMIT 1`)
      .bind(parsed.data.id)
      .first<{
        id: string;
        seo_title: string;
        seo_description: string;
        noindex: number;
        sections_json: string;
        default_sections_json: string;
      }>();
    if (!page) {
      throw new AppError('NOT_FOUND', 'Page not found.', 404, true);
    }

    const canToggleLocks = hasPermission(ctx.permissions, 'pages:lock');
    let nextSectionsJson = page.sections_json;

    if (parsed.data.restoreDefaults) {
      nextSectionsJson = page.default_sections_json;
    } else if (parsed.data.sections) {
      let existingSections: Array<z.infer<typeof SectionSchema>> = [];
      try {
        existingSections = JSON.parse(page.sections_json) as Array<z.infer<typeof SectionSchema>>;
      } catch {
        existingSections = [];
      }
      const existingById = new Map(existingSections.map((s) => [s.id, s]));

      const sanitized = parsed.data.sections.map((incoming) => {
        const prev = existingById.get(incoming.id);
        if (prev?.contentLocked && !canToggleLocks) {
          throw new AppError(
            'SECTION_CONTENT_LOCKED',
            `Section "${incoming.id}" is content-locked. Only an owner can modify it.`,
            403,
            true,
          );
        }
        if (prev?.designLocked && !canToggleLocks && prev.variant !== incoming.variant) {
          throw new AppError(
            'SECTION_DESIGN_LOCKED',
            `Section "${incoming.id}" is design-locked. Only an owner can change its variant.`,
            403,
            true,
          );
        }
        return {
          ...incoming,
          heading: sanitizePlainText(incoming.heading),
          body: sanitizePlainText(incoming.body),
          designLocked: canToggleLocks ? incoming.designLocked : Boolean(prev?.designLocked),
          contentLocked: canToggleLocks ? incoming.contentLocked : Boolean(prev?.contentLocked),
        };
      });
      nextSectionsJson = JSON.stringify(sanitized);
    }

    await db
      .prepare(
        `UPDATE pages
         SET seo_title = ?, seo_description = ?, noindex = ?, sections_json = ?,
             updated_by = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        parsed.data.seo_title !== undefined ? sanitizePlainText(parsed.data.seo_title) : page.seo_title,
        parsed.data.seo_description !== undefined
          ? sanitizePlainText(parsed.data.seo_description)
          : page.seo_description,
        parsed.data.noindex !== undefined ? (parsed.data.noindex ? 1 : 0) : page.noindex,
        nextSectionsJson,
        ctx.userId,
        nowIso(),
        page.id,
      )
      .run();

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: parsed.data.restoreDefaults ? 'page.restored_defaults' : 'page.updated',
      resourceType: 'page',
      resourceId: page.id,
      metadata: { canToggleLocks },
      ipHash,
    });

    return jsonResponse({ ok: true, id: page.id });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
