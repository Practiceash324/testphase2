import type { APIRoute } from 'astro';
import { generateId, getRuntimeEnv, requireD1 } from '../../../../db/client';
import { toSafeErrorResponse } from '../../../../db/errors';
import { writeAuditLog } from '../../../../db/repositories/audit';
import { requirePermission } from '../../../../security/auth';
import { hashClientIp } from '../../../../security/crypto';
import { buildCsvDocument } from '../../../../security/csv';
import { applySecurityHeaders } from '../../../../security/headers';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals, url }) => {
  const requestId = generateId('req');
  try {
    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);
    const ctx = await requirePermission(db, request, 'leads:export');

    const status = url.searchParams.get('status')?.trim() ?? '';
    const rowsRes = status
      ? await db
          .prepare(
            `SELECT id, form_slug, full_name, email, phone, status,
                    utm_source, utm_medium, utm_campaign, landing_page, created_at
             FROM leads WHERE status = ? ORDER BY created_at DESC LIMIT 1000`,
          )
          .bind(status)
          .all<Record<string, unknown>>()
      : await db
          .prepare(
            `SELECT id, form_slug, full_name, email, phone, status,
                    utm_source, utm_medium, utm_campaign, landing_page, created_at
             FROM leads ORDER BY created_at DESC LIMIT 1000`,
          )
          .all<Record<string, unknown>>();

    const headers = [
      'id',
      'form_slug',
      'full_name',
      'email',
      'phone',
      'status',
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'landing_page',
      'created_at',
    ];
    const csv = buildCsvDocument(
      headers,
      rowsRes.results.map((r) => headers.map((h) => r[h])),
    );

    const ipHash = await hashClientIp(
      request.headers.get('cf-connecting-ip') ?? 'local',
      env.SESSION_SECRET ?? 'ip-salt',
    );
    await writeAuditLog(db, {
      actorUserId: ctx.userId,
      action: 'leads.exported',
      resourceType: 'lead',
      resourceId: null,
      metadata: { rowCount: rowsRes.results.length, filterStatus: status || 'all' },
      ipHash,
    });

    const respHeaders = applySecurityHeaders(
      new Headers({
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': 'attachment; filename="leads-export.csv"',
      }),
      true,
    );
    return new Response(csv, { status: 200, headers: respHeaders });
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
