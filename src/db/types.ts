/**
 * Shared TypeScript types for Cloudflare D1 records and backend services.
 */

export type FormStatus = 'draft' | 'active' | 'inactive';
export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'skipped';
export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal'
  | 'won'
  | 'closed'
  | 'spam';

export interface FormDefinitionRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  status: FormStatus;
  thank_you_path: string;
  notification_recipients_json: string;
  send_confirmation_email: number;
  allow_file_uploads: number;
  duplicate_window_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface FormFieldRecord {
  id: string;
  form_id: string;
  name: string;
  label: string;
  field_type: string;
  required: number;
  placeholder: string;
  help_text: string;
  options_json: string;
  validation_json: string;
  sort_order: number;
}

export interface LeadRecord {
  id: string;
  submission_id: string | null;
  form_slug: string;
  full_name: string;
  email: string;
  phone: string;
  status: LeadStatus;
  assigned_to: string | null;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  landing_page: string;
  referrer: string;
  created_at: string;
  updated_at: string;
}

export interface MediaAssetRecord {
  id: string;
  object_key: string;
  original_filename: string;
  content_type: string;
  byte_size: number;
  visibility: 'public' | 'private';
  alt_text: string;
  caption: string;
  checksum_sha256: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogInput {
  actorUserId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
  ipHash?: string | null;
}

/**
 * Minimal subset of Cloudflare D1Database interface used by repositories.
 * Allows unit testing repositories with lightweight fakes or SQLite adapters.
 */
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1StatementLike;
}
