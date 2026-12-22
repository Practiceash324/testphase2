import type {
  D1DatabaseLike,
  FormDefinitionRecord,
  FormFieldRecord,
  NotificationStatus,
} from '../types';
import { generateId } from '../client';

export async function getActiveFormBySlug(
  db: D1DatabaseLike,
  slug: string,
): Promise<FormDefinitionRecord | null> {
  return db
    .prepare(
      `SELECT id, slug, name, description, status, thank_you_path,
              notification_recipients_json, send_confirmation_email,
              allow_file_uploads, duplicate_window_seconds, created_at, updated_at
       FROM form_definitions
       WHERE slug = ? AND status = 'active'
       LIMIT 1`,
    )
    .bind(slug)
    .first<FormDefinitionRecord>();
}

export async function getFormFields(
  db: D1DatabaseLike,
  formId: string,
): Promise<FormFieldRecord[]> {
  const result = await db
    .prepare(
      `SELECT id, form_id, name, label, field_type, required, placeholder,
              help_text, options_json, validation_json, sort_order
       FROM form_fields
       WHERE form_id = ?
       ORDER BY sort_order ASC`,
    )
    .bind(formId)
    .all<FormFieldRecord>();
  return result.results;
}

export async function findRecentDuplicateSubmission(
  db: D1DatabaseLike,
  formId: string,
  dedupHash: string,
  sinceIso: string,
): Promise<{ id: string } | null> {
  return db
    .prepare(
      `SELECT id FROM form_submissions
       WHERE form_id = ? AND dedup_hash = ? AND created_at >= ?
       LIMIT 1`,
    )
    .bind(formId, dedupHash, sinceIso)
    .first<{ id: string }>();
}

export interface CreateSubmissionInput {
  formId: string;
  payload: Record<string, unknown>;
  attribution: Record<string, string>;
  dedupHash: string;
  ipHash: string | null;
  consentGranted: boolean;
  conversionTokenHash: string | null;
}

export async function createFormSubmission(
  db: D1DatabaseLike,
  input: CreateSubmissionInput,
): Promise<string> {
  const id = generateId('sub');
  await db
    .prepare(
      `INSERT INTO form_submissions (
         id, form_id, payload_json, attribution_json, dedup_hash, ip_hash,
         consent_granted, notification_status, notification_attempts, conversion_token_hash
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)`,
    )
    .bind(
      id,
      input.formId,
      JSON.stringify(input.payload),
      JSON.stringify(input.attribution),
      input.dedupHash,
      input.ipHash,
      input.consentGranted ? 1 : 0,
      input.conversionTokenHash,
    )
    .run();
  return id;
}

export async function updateSubmissionNotificationStatus(
  db: D1DatabaseLike,
  submissionId: string,
  status: NotificationStatus,
  attempts: number,
  lastError: string | null,
): Promise<void> {
  await db
    .prepare(
      `UPDATE form_submissions
       SET notification_status = ?, notification_attempts = ?, notification_last_error = ?
       WHERE id = ?`,
    )
    .bind(status, attempts, lastError, submissionId)
    .run();
}
