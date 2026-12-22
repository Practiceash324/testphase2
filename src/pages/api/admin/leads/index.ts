import type { APIRoute } from 'astro';
import { z } from 'zod';
import { generateId, getRuntimeEnv, nowIso, requireD1 } from '../../../../db/client';
import { AppError, toSafeErrorResponse, ValidationError } from '../../../../db/errors';
import { recordNotification, writeAuditLog } from '../../../../db/repositories/audit';
import { sendTransactionalEmail } from '../../../../integrations/email';
import { requirePermission, verifySameOriginCsrf } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { jsonResponse } from '../../../../security/headers';
import { sanitizePlainText } from '../../../../security/validation';

export const prerender = false;

const UpdateLeadSchema = z.object({
  leadId: z.string().trim().min(3).max(100),
  status: z.enum(['new', 'contacted', 'qualified', 'proposal', 'won', 'closed', 'spam']).optional(),
  assignedTo: z.string().max(100).nullable().optional(),
  noteBody: z.string().trim().min(1).max(2000).optional(),
  retryNotification: z.boolean().optional(),
});

export const GET: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    await requirePermission(db, request, 'leads:read');

    const status = url.searchParams.get('status')?.trim() ?? '';
    const formSlug = url.searchParams.get('formSlug')?.trim() ?? '';
    const query = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? '50') || 50, 1), 200);

    const conditions: string[] = [];
    const params: unknown[] = [];
    if (status) {
      conditions.push('l.status = ?');
      params.push(status);
    }
    if (formSlug) {
      conditions.push('l.form_slug = ?');
      params.push(formSlug);
    }
    if (query) {
      conditions.push('(LOWER(l.full_name) LIKE ? OR LOWER(l.email) LIKE ? OR LOWER(l.utm_campaign) LIKE ?)');
      const like = `%${query}%`;
      params.push(like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const leadsRes = await db
      .prepare(
        `SELECT l.id, l.submission_id, l.form_slug, l.full_name, l.email, l.phone,
                l.status, l.assigned_to, l.utm_source, l.utm_medium, l.utm_campaign,
                l.utm_content, l.utm_term, l.landing_page, l.referrer,
                l.created_at, l.updated_at,
                fs.notification_status, fs.notification_attempts, fs.notification_last_error
         FROM leads l
         LEFT JOIN form_submissions fs ON fs.id = l.submission_id
         ${whereClause}
         ORDER BY l.created_at DESC
         LIMIT ?`,
      )
      .bind(...params, limit)
      .all();

    return jsonResponse({ leads: leadsRes.results });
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
    const ctx = await requirePermission(db, request, 'leads:write');

    const body = await request.json().catch(() => null);
    const parsed = UpdateLeadSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid lead update.');
    }

    const lead = await db
      .prepare(`SELECT id, submission_id, form_slug, full_name, email, status, assigned_to FROM leads WHERE id = ? LIMIT 1`)
      .bind(parsed.data.leadId)
      .first<{
        id: string;
        submission_id: string | null;
        form_slug: string;
        full_name: string;
        email: string;
        status: string;
        assigned_to: string | null;
      }>();

    if (!lead) {
      throw new AppError('NOT_FOUND', 'Lead not found.', 404, true);
    }

    if (parsed.data.status !== undefined || parsed.data.assignedTo !== undefined) {
      await db
        .prepare(`UPDATE leads SET status = ?, assigned_to = ?, updated_at = ? WHERE id = ?`)
        .bind(
          parsed.data.status ?? lead.status,
          parsed.data.assignedTo === undefined ? lead.assigned_to : parsed.data.assignedTo,
          nowIso(),
          lead.id,
        )
        .run();
    }

    let noteId: string | null = null;
    if (parsed.data.noteBody) {
      noteId = generateId('note');
      await db
        .prepare(`INSERT INTO lead_notes (id, lead_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)`)
        .bind(noteId, lead.id, ctx.userId, sanitizePlainText(parsed.data.noteBody), nowIso())
        .run();
    }

    let notificationResult: string | null = null;
    if (parsed.data.retryNotification && lead.submission_id) {
      const recipient = env.ADMIN_NOTIFICATION_EMAIL?.trim() ?? '';
      const mail = await sendTransactionalEmail({
        apiKey: env.RESEND_API_KEY,
        from: env.EMAIL_FROM_ADDRESS,
        to: recipient ? [recipient] : [],
        subject: `Retry: ${lead.form_slug} lead from ${lead.full_name}`,
        text: `Lead ID: ${lead.id}\nName: ${lead.full_name}\nEmail: ${lead.email}\nStatus: ${parsed.data.status ?? lead.status}`,
      });
      notificationResult = mail.status;
      if (mail.status !== 'skipped_unconfigured') {
        await db
          .prepare(
            `UPDATE form_submissions
             SET notification_status = ?, notification_attempts = notification_attempts + 1, notification_last_error = ?
             WHERE id = ?`,
          )
          .bind(mail.ok ? 'sent' : 'failed', mail.ok ? null : mail.error ?? 'Retry failed', lead.submission_id)
          .run();
        await recordNotification(db, {
          channel: 'email',
          eventType: 'form_submission_retry',
          recipient: recipient || 'unconfigured',
          relatedEntityType: 'form_submission',
          relatedEntityId: lead.submission_id,
          status: mail.ok ? 'sent' : 'failed',
          attempts: 1,
          lastError: mail.error ?? null,
          sentAt: mail.ok ? nowIso() : null,
        });
      }
    }

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'lead.updated',
      resourceType: 'lead',
      resourceId: lead.id,
      metadata: {
        status: parsed.data.status ?? lead.status,
        noteAdded: Boolean(noteId),
        notificationRetry: notificationResult,
      },
      ipHash,
    });

    return jsonResponse({ ok: true, leadId: lead.id, noteId, notificationResult });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
