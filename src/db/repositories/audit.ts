import type { AuditLogInput, D1DatabaseLike } from '../types';
import { generateId } from '../client';

const FORBIDDEN_METADATA_KEYS = /password|secret|token|apikey|api_key|authorization|cookie/i;

/**
 * Strip potentially sensitive keys before writing audit metadata to D1.
 */
function scrubMetadata(
  input: AuditLogInput['metadata'],
): Record<string, string | number | boolean | null> {
  if (!input) return {};
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input)) {
    if (FORBIDDEN_METADATA_KEYS.test(key)) continue;
    safe[key] = value;
  }
  return safe;
}

export async function writeAuditLog(
  db: D1DatabaseLike,
  entry: AuditLogInput,
): Promise<string> {
  const id = generateId('aud');
  await db
    .prepare(
      `INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, metadata_json, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      entry.actorUserId ?? null,
      entry.action,
      entry.resourceType,
      entry.resourceId ?? null,
      JSON.stringify(scrubMetadata(entry.metadata)),
      entry.ipHash ?? null,
    )
    .run();
  return id;
}

export async function recordNotification(
  db: D1DatabaseLike,
  input: {
    channel: 'email' | 'webhook';
    eventType: string;
    recipient: string;
    relatedEntityType?: string | null;
    relatedEntityId?: string | null;
    status: 'pending' | 'sent' | 'failed';
    attempts: number;
    lastError?: string | null;
    sentAt?: string | null;
  },
): Promise<string> {
  const id = generateId('ntf');
  await db
    .prepare(
      `INSERT INTO notifications (
         id, channel, event_type, recipient, related_entity_type, related_entity_id,
         status, attempts, last_error, sent_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.channel,
      input.eventType,
      input.recipient,
      input.relatedEntityType ?? null,
      input.relatedEntityId ?? null,
      input.status,
      input.attempts,
      input.lastError ?? null,
      input.sentAt ?? null,
    )
    .run();
  return id;
}
