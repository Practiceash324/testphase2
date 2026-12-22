import type { APIRoute } from 'astro';
import { generateId, getRuntimeEnv, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse } from '../../../../db/errors';
import { requirePermission } from '../../../../security/auth';
import { jsonResponse } from '../../../../security/headers';
import { ADMIN_MODULES } from '../../../../security/rbac';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, params }) => {
  const requestId = generateId('req');

  try {
    const moduleId = (params.module ?? '').trim();
    const mod = ADMIN_MODULES.find((m) => m.id === moduleId);
    if (!mod) {
      throw new AppError('NOT_FOUND', 'Unknown admin module.', 404, true);
    }

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    await requirePermission(db, request, mod.requiredPermission);

    switch (moduleId) {
      case 'forms-leads': {
        const [forms, leads] = await Promise.all([
          db
            .prepare(
              `SELECT id, slug, name, status, thank_you_path, updated_at
               FROM form_definitions ORDER BY name ASC LIMIT 50`,
            )
            .all(),
          db
            .prepare(
              `SELECT id, form_slug, full_name, email, status, utm_source, created_at
               FROM leads ORDER BY created_at DESC LIMIT 50`,
            )
            .all(),
        ]);
        return jsonResponse({
          module: mod,
          sections: [
            { title: 'Form Definitions', rows: forms.results },
            { title: 'Recent Leads', rows: leads.results },
          ],
        });
      }

      case 'blog': {
        const posts = await db
          .prepare(
            `SELECT id, slug, title, source_type, status, published_at, updated_at
             FROM blog_posts ORDER BY updated_at DESC LIMIT 50`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Articles', rows: posts.results }],
        });
      }

      case 'comments': {
        const comments = await db
          .prepare(
            `SELECT id, post_id, author_name, status, created_at
             FROM comments ORDER BY created_at DESC LIMIT 50`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Comment Queue', rows: comments.results }],
        });
      }

      case 'pages':
      case 'content': {
        const pages = await db
          .prepare(
            `SELECT id, slug, title, status, noindex, updated_at
             FROM pages ORDER BY slug ASC LIMIT 50`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Managed Pages', rows: pages.results }],
        });
      }

      case 'media': {
        const assets = await db
          .prepare(
            `SELECT id, original_filename, content_type, byte_size, visibility, created_at
             FROM media_assets ORDER BY created_at DESC LIMIT 50`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Media Assets', rows: assets.results }],
        });
      }

      case 'seo': {
        const [pages, redirects] = await Promise.all([
          db
            .prepare(
              `SELECT slug, seo_title, seo_description, noindex
               FROM pages ORDER BY slug ASC LIMIT 50`,
            )
            .all(),
          db
            .prepare(
              `SELECT id, source_path, destination_url, status_code, enabled
               FROM redirects ORDER BY source_path ASC LIMIT 50`,
            )
            .all(),
        ]);
        return jsonResponse({
          module: mod,
          sections: [
            { title: 'Page SEO Metadata', rows: pages.results },
            { title: 'Redirects', rows: redirects.results },
          ],
        });
      }

      case 'navigation': {
        const items = await db
          .prepare(
            `SELECT id, location, label, href, sort_order, visible
             FROM navigation_items ORDER BY location ASC, sort_order ASC LIMIT 100`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Navigation Items', rows: items.results }],
        });
      }

      case 'newsletter': {
        const subscribers = await db
          .prepare(
            `SELECT id, email, status, source_page, consent_at, created_at
             FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 50`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Subscribers', rows: subscribers.results }],
        });
      }

      case 'tools': {
        const tools = await db
          .prepare(
            `SELECT slug, name, category, enabled, sort_order
             FROM tools_config ORDER BY sort_order ASC LIMIT 50`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Marketing Tools Registry', rows: tools.results }],
        });
      }

      case 'integrations': {
        return jsonResponse({
          module: mod,
          sections: [
            {
              title: 'Runtime Binding Status',
              rows: [
                { service: 'Cloudflare D1 Database (DB)', status: env.DB ? 'configured' : 'pending_binding' },
                { service: 'Cloudflare R2 Storage (MEDIA_BUCKET)', status: env.MEDIA_BUCKET ? 'configured' : 'pending_binding' },
                { service: 'Cloudflare Turnstile', status: env.TURNSTILE_SECRET_KEY ? 'configured' : 'pending_secret' },
                { service: 'Transactional Email (Resend)', status: env.RESEND_API_KEY && env.EMAIL_FROM_ADDRESS ? 'configured' : 'pending_secret' },
                { service: 'Session Salt (SESSION_SECRET)', status: env.SESSION_SECRET ? 'configured' : 'pending_secret' },
                { service: 'Initial Owner Bootstrap Token', status: env.ADMIN_BOOTSTRAP_TOKEN ? 'set' : 'not_set' },
              ],
            },
          ],
        });
      }

      case 'settings': {
        const settings = await db
          .prepare(
            `SELECT key, value_json, category, is_public, updated_at
             FROM site_settings ORDER BY category ASC, key ASC LIMIT 50`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Non-Secret Site Settings', rows: settings.results }],
        });
      }

      case 'analytics':
      case 'tracking': {
        const settings = await db
          .prepare(
            `SELECT key, value_json, is_public
             FROM site_settings WHERE category = 'tracking' ORDER BY key ASC`,
          )
          .all();
        return jsonResponse({
          module: mod,
          sections: [{ title: 'Tracking Configuration', rows: settings.results }],
        });
      }

      case 'academy': {
        return jsonResponse({
          module: mod,
          reserved: true,
          sections: [
            {
              title: 'Reserved Architecture Slot',
              rows: [
                { item: 'Subdomain', value: 'academy.ashishmishra.com' },
                { item: 'Status', value: 'Reserved for future LMS development (not active)' },
              ],
            },
          ],
        });
      }

      default:
        return jsonResponse({ module: mod, sections: [] });
    }
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
