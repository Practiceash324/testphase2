import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { D1DatabaseLike, D1StatementLike } from '../src/db/types';
import { handlePublicFormSubmission } from '../src/features/submissions/service';
import { listLeads } from '../src/db/repositories/leads';
import { writeAuditLog } from '../src/db/repositories/audit';
import { checkRateLimit } from '../src/security/rate-limit';
import { isSafeHttpOrRelativeUrl } from '../src/security/validation';
import {
  buildR2ObjectKey,
  isSafeR2Key,
  prepareR2Upload,
  sanitizeFilename,
} from '../src/integrations/r2-storage';
import { verifyTurnstileToken } from '../src/integrations/turnstile';
import { AppError, RateLimitError, ValidationError } from '../src/db/errors';

const root = process.cwd();

/**
 * Real SQLite adapter implementing the D1DatabaseLike interface via Node 22 built-in node:sqlite.
 * Tests exact D1 SQL migrations, foreign keys, CHECK/UNIQUE constraints, and parameterized queries.
 */
function createMigratedTestDb(): { d1: D1DatabaseLike; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');

  const m1 = readFileSync(path.join(root, 'src/db/migrations/0001_initial_schema.sql'), 'utf-8');
  const m2 = readFileSync(path.join(root, 'src/db/migrations/0002_seed_core_defaults.sql'), 'utf-8');
  const seed = readFileSync(path.join(root, 'src/db/seeds/dev_seed.sql'), 'utf-8');

  raw.exec(m1);
  raw.exec(m2);
  // Re-run seed migration to prove idempotency
  raw.exec(m2);
  raw.exec(seed);

  const makeStatement = (sql: string, boundValues: unknown[] = []): D1StatementLike => ({
    bind(...values: unknown[]) {
      return makeStatement(sql, values);
    },
    async first<T = unknown>() {
      const stmt = raw.prepare(sql);
      const row = stmt.get(...(boundValues as never[])) as T | undefined;
      return row ?? null;
    },
    async all<T = unknown>() {
      const stmt = raw.prepare(sql);
      const rows = stmt.all(...(boundValues as never[])) as T[];
      return { results: rows };
    },
    async run() {
      const stmt = raw.prepare(sql);
      const res = stmt.run(...(boundValues as never[]));
      return { success: true, meta: { changes: Number(res.changes ?? 0) } };
    },
  });

  return {
    raw,
    d1: {
      prepare(query: string) {
        return makeStatement(query);
      },
    },
  };
}

describe('Phase 3 D1 migrations & backend integrity', () => {
  it('applies migrations idempotently with 6 system roles and 5 form templates', () => {
    const { raw } = createMigratedTestDb();
    const roleCount = raw.prepare('SELECT COUNT(*) AS c FROM roles').get() as { c: number };
    const formCount = raw.prepare('SELECT COUNT(*) AS c FROM form_definitions').get() as { c: number };
    const permCount = raw.prepare('SELECT COUNT(*) AS c FROM permissions').get() as { c: number };
    const toolCount = raw.prepare('SELECT COUNT(*) AS c FROM tools_config').get() as { c: number };
    expect(roleCount.c).toBe(6);
    expect(formCount.c).toBe(5);
    expect(permCount.c).toBe(23);
    expect(toolCount.c).toBe(4);
    raw.close();
  });

  it('saves valid submission & lead, deduplicates repeats, and handles email failures without losing data', async () => {
    const { d1, raw } = createMigratedTestDb();

    const failingFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ message: 'provider down' }), { status: 500 });

    const first = await handlePublicFormSubmission({
      db: d1,
      env: {
        RESEND_API_KEY: 'test-key-not-real',
        EMAIL_FROM_ADDRESS: 'noreply@example.com',
        ADMIN_NOTIFICATION_EMAIL: 'owner@example.com',
        SESSION_SECRET: 'test-salt',
      },
      clientIp: '203.0.113.10',
      fetchImpl: failingFetch,
      rawBody: {
        form_slug: 'contact',
        full_name: 'Test Learner',
        email: 'learner@example.com',
        topic: 'tracking',
        message: 'Testing form persistence during simulated email outage.',
        consent_granted: true,
        attribution: {
          utm_source: 'google',
          utm_medium: 'cpc',
          utm_campaign: 'tracking-audit',
          landing_page: '/services/advanced-tracking/',
        },
      },
    });

    // Lead MUST be saved even when email provider fails
    expect(first.duplicate).toBe(false);
    expect(first.notificationStatus).toBe('failed');
    expect(first.redirectPath).toBe('/thank-you/contact/');
    expect(first.conversionToken).toBeTruthy();

    const leads = await listLeads(d1);
    expect(leads).toHaveLength(1);
    expect(leads[0]?.utm_source).toBe('google');
    expect(leads[0]?.utm_campaign).toBe('tracking-audit');

    // Notification failure recorded for retry
    const failedNotif = raw
      .prepare('SELECT status, attempts FROM notifications WHERE related_entity_id = ?')
      .get(first.submissionId) as { status: string; attempts: number };
    expect(failedNotif.status).toBe('failed');
    expect(failedNotif.attempts).toBe(1);

    // Repeating identical submission inside duplicate window returns duplicate=true
    const repeat = await handlePublicFormSubmission({
      db: d1,
      env: { SESSION_SECRET: 'test-salt' },
      clientIp: '203.0.113.10',
      rawBody: {
        form_slug: 'contact',
        full_name: 'Test Learner',
        email: 'learner@example.com',
        topic: 'tracking',
        message: 'Testing form persistence during simulated email outage.',
        consent_granted: true,
      },
    });
    expect(repeat.duplicate).toBe(true);
    expect(repeat.conversionToken).toBeNull();
    expect(await listLeads(d1)).toHaveLength(1);
    raw.close();
  });

  it('enforces D1-backed rate limiting and rejects invalid inputs & bot-check failures', async () => {
    const { d1, raw } = createMigratedTestDb();

    for (let i = 1; i <= 3; i += 1) {
      const res = await checkRateLimit(d1, {
        scope: 'test',
        identifier: 'iphash',
        maxRequests: 3,
        windowSeconds: 60,
      }, 1700000000);
      expect(res.allowed).toBe(true);
    }
    const blocked = await checkRateLimit(d1, {
      scope: 'test',
      identifier: 'iphash',
      maxRequests: 3,
      windowSeconds: 60,
    }, 1700000000);
    expect(blocked.allowed).toBe(false);

    // Turnstile strictly rejects missing token when secret is configured
    const missingToken = await verifyTurnstileToken({ secretKey: 'configured-secret', token: '' });
    expect(missingToken.ok).toBe(false);
    expect(missingToken.status).toBe('missing_token');

    await expect(
      handlePublicFormSubmission({
        db: d1,
        env: { TURNSTILE_SECRET_KEY: 'configured-secret' },
        rawBody: {
          form_slug: 'contact',
          full_name: 'Bot',
          email: 'bot@example.com',
          message: 'Automated message attempting bypass without token.',
        },
      }),
    ).rejects.toBeInstanceOf(AppError);

    // Validation rejects bad URL schemes & short messages
    expect(isSafeHttpOrRelativeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpOrRelativeUrl('data:text/html,<h1>x</h1>')).toBe(false);
    expect(isSafeHttpOrRelativeUrl('//evil.example/path')).toBe(false);
    expect(isSafeHttpOrRelativeUrl('/contact/')).toBe(true);
    expect(isSafeHttpOrRelativeUrl('https://ashishmishra.com/about/')).toBe(true);

    await expect(
      handlePublicFormSubmission({
        db: d1,
        env: {},
        rawBody: { form_slug: 'contact', full_name: 'A', email: 'bad', message: 'hi' },
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    // Exhaust form_submit rate limit -> RateLimitError (429)
    for (let i = 0; i < 10; i += 1) {
      await checkRateLimit(d1, {
        scope: 'form_submit',
        identifier: 'flood@example.com',
        maxRequests: 10,
        windowSeconds: 300,
      });
    }
    await expect(
      handlePublicFormSubmission({
        db: d1,
        env: {},
        rawBody: {
          form_slug: 'contact',
          full_name: 'Flood Test',
          email: 'flood@example.com',
          message: 'Testing rate limiter rejects excessive submission volume.',
        },
      }),
    ).rejects.toBeInstanceOf(RateLimitError);

    raw.close();
  });

  it('validates R2 uploads, blocks SVG/path traversal, and scrubs secrets from audit logs', async () => {
    const validImg = await prepareR2Upload(new Uint8Array([137, 80, 78, 71]), {
      filename: '../../My Photo!.PNG',
      contentType: 'image/png',
      visibility: 'public',
    });
    expect(validImg.sanitizedFilename).toBe('my-photo-.png');
    expect(isSafeR2Key(validImg.objectKey)).toBe(true);
    expect(validImg.objectKey.startsWith('public/')).toBe(true);

    expect(isSafeR2Key('../private/secret.pdf')).toBe(false);
    expect(isSafeR2Key(buildR2ObjectKey('private', 'pdf'))).toBe(true);
    expect(sanitizeFilename('..\\..\\evil.sh')).toBe('evil.sh');

    await expect(
      prepareR2Upload(new Uint8Array([60, 115, 118, 103]), {
        filename: 'xss.svg',
        contentType: 'image/svg+xml',
        visibility: 'public',
      }),
    ).rejects.toBeInstanceOf(ValidationError);

    const { d1, raw } = createMigratedTestDb();
    const auditId = await writeAuditLog(d1, {
      action: 'test.scrub',
      resourceType: 'setting',
      metadata: {
        settingKey: 'theme',
        password: 'MUST_NOT_BE_STORED',
        apiKey: 'MUST_NOT_BE_STORED',
        sessionToken: 'MUST_NOT_BE_STORED',
      },
    });
    const row = raw
      .prepare('SELECT metadata_json FROM audit_logs WHERE id = ?')
      .get(auditId) as { metadata_json: string };
    expect(row.metadata_json).toContain('theme');
    expect(row.metadata_json).not.toContain('MUST_NOT_BE_STORED');
    raw.close();
  });
});
