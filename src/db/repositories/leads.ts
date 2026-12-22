import type { D1DatabaseLike, LeadRecord } from '../types';
import { generateId } from '../client';

export interface CreateLeadInput {
  submissionId: string | null;
  formSlug: string;
  fullName: string;
  email: string;
  phone?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingPage?: string;
  referrer?: string;
}

export async function createLead(
  db: D1DatabaseLike,
  input: CreateLeadInput,
): Promise<string> {
  const id = generateId('lead');
  await db
    .prepare(
      `INSERT INTO leads (
         id, submission_id, form_slug, full_name, email, phone, status,
         utm_source, utm_medium, utm_campaign, utm_content, utm_term,
         landing_page, referrer
       ) VALUES (?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.submissionId,
      input.formSlug,
      input.fullName,
      input.email.toLowerCase(),
      input.phone ?? '',
      input.utmSource ?? '',
      input.utmMedium ?? '',
      input.utmCampaign ?? '',
      input.utmContent ?? '',
      input.utmTerm ?? '',
      input.landingPage ?? '',
      input.referrer ?? '',
    )
    .run();
  return id;
}

export async function listLeads(
  db: D1DatabaseLike,
  options: { status?: string; limit?: number; offset?: number } = {},
): Promise<LeadRecord[]> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const offset = Math.max(options.offset ?? 0, 0);

  if (options.status) {
    const res = await db
      .prepare(
        `SELECT * FROM leads WHERE status = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      )
      .bind(options.status, limit, offset)
      .all<LeadRecord>();
    return res.results;
  }

  const res = await db
    .prepare(`SELECT * FROM leads ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(limit, offset)
    .all<LeadRecord>();
  return res.results;
}

export async function upsertNewsletterSubscriber(
  db: D1DatabaseLike,
  input: {
    email: string;
    sourcePage: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    consentAt: string;
  },
): Promise<void> {
  const id = generateId('subscr');
  await db
    .prepare(
      `INSERT INTO newsletter_subscribers (
         id, email, status, source_page, utm_source, utm_medium, utm_campaign, consent_at
       ) VALUES (?, ?, 'active', ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         status = 'active',
         unsubscribed_at = NULL,
         consent_at = excluded.consent_at`,
    )
    .bind(
      id,
      input.email.toLowerCase(),
      input.sourcePage,
      input.utmSource ?? '',
      input.utmMedium ?? '',
      input.utmCampaign ?? '',
      input.consentAt,
    )
    .run();
}
