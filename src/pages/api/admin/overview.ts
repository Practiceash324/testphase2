import type { APIRoute } from 'astro';
import { generateId, getRuntimeEnv, requireD1 } from '../../../db/client';
import { toSafeErrorResponse } from '../../../db/errors';
import { requirePermission } from '../../../security/auth';
import { jsonResponse } from '../../../security/headers';
import { hasPermission } from '../../../security/rbac';

export const prerender = false;

async function countTable(
  db: ReturnType<typeof requireD1>,
  query: string,
): Promise<number> {
  const row = await db.prepare(query).first<{ count: number }>();
  return Number(row?.count ?? 0);
}

export const GET: APIRoute = async ({ request, locals }) => {
  const requestId = generateId('req');

  try {
    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'overview:read');

    const [
      leadsCount,
      newLeadsCount,
      submissionsCount,
      activeFormsCount,
      blogPostsCount,
      pendingCommentsCount,
      mediaCount,
      newsletterCount,
      adminUsersCount,
      activeSessionsCount,
    ] = await Promise.all([
      countTable(db, 'SELECT COUNT(*) AS count FROM leads'),
      countTable(db, "SELECT COUNT(*) AS count FROM leads WHERE status = 'new'"),
      countTable(db, 'SELECT COUNT(*) AS count FROM form_submissions'),
      countTable(db, "SELECT COUNT(*) AS count FROM form_definitions WHERE status = 'active'"),
      countTable(db, 'SELECT COUNT(*) AS count FROM blog_posts'),
      countTable(db, "SELECT COUNT(*) AS count FROM comments WHERE status = 'pending'"),
      countTable(db, 'SELECT COUNT(*) AS count FROM media_assets'),
      countTable(db, "SELECT COUNT(*) AS count FROM newsletter_subscribers WHERE status = 'active'"),
      countTable(db, 'SELECT COUNT(*) AS count FROM admin_users'),
      countTable(
        db,
        "SELECT COUNT(*) AS count FROM sessions WHERE revoked_at IS NULL AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
      ),
    ]);

    const recentAudit = hasPermission(ctx.permissions, 'security:manage')
      ? (
          await db
            .prepare(
              `SELECT a.id, u.email AS actor_email, a.action, a.resource_type, a.created_at
               FROM audit_logs a
               LEFT JOIN admin_users u ON u.id = a.actor_user_id
               ORDER BY a.created_at DESC
               LIMIT 8`,
            )
            .all<{
              id: string;
              actor_email: string | null;
              action: string;
              resource_type: string;
              created_at: string;
            }>()
        ).results
      : [];

    return jsonResponse({
      counts: {
        leads: leadsCount,
        newLeads: newLeadsCount,
        submissions: submissionsCount,
        activeForms: activeFormsCount,
        blogPosts: blogPostsCount,
        pendingComments: pendingCommentsCount,
        mediaAssets: mediaCount,
        newsletterSubscribers: newsletterCount,
        adminUsers: adminUsersCount,
        activeSessions: activeSessionsCount,
      },
      bindings: {
        d1Configured: Boolean(env.DB),
        r2Configured: Boolean(env.MEDIA_BUCKET),
        turnstileConfigured: Boolean(env.TURNSTILE_SECRET_KEY),
        emailConfigured: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM_ADDRESS),
        sessionSecretConfigured: Boolean(env.SESSION_SECRET),
      },
      recentAudit,
      phase: 4,
    });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
