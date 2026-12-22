import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { D1DatabaseLike, D1StatementLike } from '../src/db/types';
import { createOrInviteAdminUser } from '../src/db/repositories/users';
import { createSession } from '../src/security/auth';
import { buildCsvDocument, escapeCsvCell } from '../src/security/csv';
import { consumeOneTimeConversionToken } from '../src/features/submissions/thank-you';
import { handlePublicFormSubmission } from '../src/features/submissions/service';
import {
  ALLOWED_TRACKING_EVENTS,
  canDispatchCategory,
  extractAttributionFromUrl,
  sanitizeEventParams,
} from '../src/lib/tracking';
import {
  buildUtmUrl,
  calculateCampaignPlan,
  calculateCpc,
  calculateRoas,
} from '../src/features/tools/calculations';
import { dispatchSignedWebhook, isSafeWebhookUrl } from '../src/integrations/webhooks';
import { POST as formsPost } from '../src/pages/api/admin/forms/index';
import { GET as leadsExportGet } from '../src/pages/api/admin/leads/export';
import { PATCH as pagesPatch } from '../src/pages/api/admin/pages/index';
import { PATCH as settingsPatch } from '../src/pages/api/admin/settings/index';
import { POST as blogPost, PATCH as blogPatch } from '../src/pages/api/admin/blog/index';
import { POST as newsletterPost } from '../src/pages/api/newsletter/subscribe';
import { PATCH as toolsPatch } from '../src/pages/api/admin/tools/index';

const root = process.cwd();

function createMigratedTestDb(): { d1: D1DatabaseLike; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(readFileSync(path.join(root, 'src/db/migrations/0001_initial_schema.sql'), 'utf-8'));
  raw.exec(readFileSync(path.join(root, 'src/db/migrations/0002_seed_core_defaults.sql'), 'utf-8'));

  const makeStatement = (sql: string, boundValues: unknown[] = []): D1StatementLike => ({
    bind(...values: unknown[]) {
      return makeStatement(sql, values);
    },
    async first<T = unknown>() {
      const row = raw.prepare(sql).get(...(boundValues as never[])) as T | undefined;
      return row ?? null;
    },
    async all<T = unknown>() {
      const rows = raw.prepare(sql).all(...(boundValues as never[])) as T[];
      return { results: rows };
    },
    async run() {
      const res = raw.prepare(sql).run(...(boundValues as never[]));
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

function makeLocals(d1: D1DatabaseLike) {
  return {
    runtime: {
      env: { DB: d1, SESSION_SECRET: 'test-salt-value', SITE_URL: 'https://example.test' },
    },
  };
}

function bearerReq(url: string, token: string, method = 'GET', body?: unknown): Request {
  return new Request(url, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      host: 'example.test',
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe('Phase 5 forms, thank-you gating, CMS, locking & safe CSV', () => {
  it('neutralizes spreadsheet formula injection in CSV exports', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(escapeCsvCell('+1+1')).toBe('"\'+1+1"');
    expect(escapeCsvCell('normal text')).toBe('"normal text"');
    const doc = buildCsvDocument(['name', 'note'], [['Alice', '=SUM(A1:A2)']]);
    expect(doc).toContain('"\'=SUM(A1:A2)"');
  });

  it('allows one-time thank-you conversion firing only once and rejects direct/missing tokens', async () => {
    const { d1, raw } = createMigratedTestDb();
    const out = await handlePublicFormSubmission({
      db: d1,
      env: { SESSION_SECRET: 'salt' },
      clientIp: '198.51.100.5',
      rawBody: {
        form_slug: 'contact',
        full_name: 'Test Learner',
        email: 'learner@example.test',
        topic: 'general',
        message: 'Testing conversion gating token.',
        consent_granted: true,
      },
    });
    expect(out.conversionToken).toBeTruthy();

    expect((await consumeOneTimeConversionToken(d1, null)).valid).toBe(false);
    expect((await consumeOneTimeConversionToken(d1, out.conversionToken)).valid).toBe(true);
    // Refresh / second attempt must return false
    expect((await consumeOneTimeConversionToken(d1, out.conversionToken)).valid).toBe(false);

    raw.close();
  });

  it('supports form duplication, blog lifecycle, page locks, newsletter upsert, and rejects secret keys in settings', async () => {
    const { d1, raw } = createMigratedTestDb();
    const locals = makeLocals(d1);

    const owner = await createOrInviteAdminUser(d1, { email: 'own@example.test', displayName: 'Owner', roleSlug: 'owner', status: 'active' });
    const editor = await createOrInviteAdminUser(d1, { email: 'ed@example.test', displayName: 'Editor', roleSlug: 'editor', status: 'active' });
    const leadMgr = await createOrInviteAdminUser(d1, { email: 'lm@example.test', displayName: 'Lead Mgr', roleSlug: 'lead_manager', status: 'active' });

    const ownerSes = await createSession(d1, { userId: owner.userId });
    const editorSes = await createSession(d1, { userId: editor.userId });
    const leadSes = await createSession(d1, { userId: leadMgr.userId });

    // Duplicate seeded contact form as owner
    const dupRes = await formsPost({
      request: bearerReq('https://example.test/api/admin/forms/', ownerSes.rawToken, 'POST', {
        action: 'duplicate',
        sourceFormId: 'form_contact',
        slug: 'workshop-enquiry',
        name: 'Workshop Enquiry',
        status: 'active',
      }),
      locals,
    } as unknown as Parameters<typeof formsPost>[0]);
    expect(dupRes.status).toBe(201);

    // Newsletter subscription persists + returns thank-you cookie
    const nlRes = await newsletterPost({
      request: new Request('https://example.test/api/newsletter/subscribe/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'reader@example.test',
          consent_granted: true,
          source_page: '/blog/',
          attribution: { utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'notes' },
        }),
      }),
      locals,
      url: new URL('https://example.test/api/newsletter/subscribe/'),
    } as unknown as Parameters<typeof newsletterPost>[0]);
    expect(nlRes.status).toBe(201);
    expect(nlRes.headers.get('set-cookie')).toContain('am_conv_once=');

    // Blog create & publish by editor
    const blogCreate = await blogPost({
      request: bearerReq('https://example.test/api/admin/blog/', editorSes.rawToken, 'POST', {
        slug: 'ga4-consent-guide',
        title: 'GA4 Consent Guide',
        excerpt: 'Practical consent basics.',
        status: 'draft',
      }),
      locals,
    } as unknown as Parameters<typeof blogPost>[0]);
    expect(blogCreate.status).toBe(201);
    const { id: postId } = (await blogCreate.json()) as { id: string };

    const blogPublish = await blogPatch({
      request: bearerReq('https://example.test/api/admin/blog/', editorSes.rawToken, 'PATCH', {
        id: postId,
        status: 'published',
      }),
      locals,
    } as unknown as Parameters<typeof blogPatch>[0]);
    expect(blogPublish.status).toBe(200);

    // Page lock enforcement: editor cannot edit a content-locked section
    raw
      .prepare(
        `INSERT INTO pages (id, slug, title, sections_json, default_sections_json, status)
         VALUES ('pg_home', '/', 'Home', ?, ?, 'published')`,
      )
      .run(
        JSON.stringify([{ id: 'hero', type: 'hero', visible: true, designLocked: true, contentLocked: true, heading: 'Locked Hero', body: '', variant: 'default' }]),
        JSON.stringify([{ id: 'hero', type: 'hero', visible: true, designLocked: false, contentLocked: false, heading: 'Default Hero', body: '', variant: 'default' }]),
      );

    const lockedAttempt = await pagesPatch({
      request: bearerReq('https://example.test/api/admin/pages/', editorSes.rawToken, 'PATCH', {
        id: 'pg_home',
        sections: [{ id: 'hero', type: 'hero', visible: true, heading: 'Hacked', body: '', variant: 'alt' }],
      }),
      locals,
    } as unknown as Parameters<typeof pagesPatch>[0]);
    expect(lockedAttempt.status).toBe(403);

    // Secret key rejected by site_settings API
    const secretAttempt = await settingsPatch({
      request: bearerReq('https://example.test/api/admin/settings/', ownerSes.rawToken, 'PATCH', {
        key: 'resend_api_key',
        value: 'should-fail',
      }),
      locals,
    } as unknown as Parameters<typeof settingsPatch>[0]);
    expect(secretAttempt.status).toBe(400);

    // CSV export allowed for lead_manager, denied for editor
    const exportOk = await leadsExportGet({
      request: bearerReq('https://example.test/api/admin/leads/export/', leadSes.rawToken),
      locals,
      url: new URL('https://example.test/api/admin/leads/export/'),
    } as unknown as Parameters<typeof leadsExportGet>[0]);
    expect(exportOk.status).toBe(200);
    expect(exportOk.headers.get('content-type')).toContain('text/csv');

    const exportDenied = await leadsExportGet({
      request: bearerReq('https://example.test/api/admin/leads/export/', editorSes.rawToken),
      locals,
      url: new URL('https://example.test/api/admin/leads/export/'),
    } as unknown as Parameters<typeof leadsExportGet>[0]);
    expect(exportDenied.status).toBe(403);

    // Owner can toggle a tool visibility config
    const toolRes = await toolsPatch({
      request: bearerReq('https://example.test/api/admin/tools/', ownerSes.rawToken, 'PATCH', {
        slug: 'roas-calculator',
        enabled: true,
        description: 'Updated description.',
      }),
      locals,
    } as unknown as Parameters<typeof toolsPatch>[0]);
    expect(toolRes.status).toBe(200);

    raw.close();
  });
});

describe('Phase 6 tracking, consent & attribution', () => {
  it('strips PII from event parameters and keeps consent closed by default', () => {
    expect(ALLOWED_TRACKING_EVENTS).toContain('form_submit');
    expect(ALLOWED_TRACKING_EVENTS).toContain('tool_interaction');

    const sanitized = sanitizeEventParams({
      form_type: 'contact',
      email: 'secret@example.test',
      phone: '+919999999999',
      full_name: 'Private',
      count: 2,
    });
    expect(sanitized).toEqual({ form_type: 'contact', count: 2 });

    expect(canDispatchCategory(null, 'analytics')).toBe(false);
    expect(canDispatchCategory({ analytics: true, marketing: false, decidedAt: '2026-01-01' }, 'analytics')).toBe(true);
    expect(canDispatchCategory({ analytics: true, marketing: false, decidedAt: '2026-01-01' }, 'marketing')).toBe(false);

    const attr = extractAttributionFromUrl(
      'https://ashishmishra.com/services/?utm_source=google&utm_medium=cpc&utm_campaign=search',
      'https://google.com',
    );
    expect(attr.utm_source).toBe('google');
    expect(attr.utm_medium).toBe('cpc');
    expect(attr.utm_campaign).toBe('search');
    expect(attr.landing_page).toContain('/services/');
  });
});

describe('Phase 7 marketing tool formulas & webhook safety', () => {
  it('builds normalized UTM URLs and rejects invalid protocols', () => {
    const ok = buildUtmUrl({
      baseUrl: 'https://ashishmishra.com/services/',
      source: 'Google Ads',
      medium: 'Paid Search',
      campaign: 'Q4 Audit',
      content: 'Variant A',
    });
    expect(ok.ok).toBe(true);
    expect(ok.url).toContain('utm_source=google-ads');
    expect(ok.url).toContain('utm_medium=paid-search');
    expect(ok.url).toContain('utm_campaign=q4-audit');
    expect(ok.url).toContain('utm_content=variant-a');

    expect(buildUtmUrl({ baseUrl: 'javascript:alert(1)', source: 'a', medium: 'b', campaign: 'c' }).ok).toBe(false);
  });

  it('calculates ROAS, CPC, and Campaign Plan metrics accurately', () => {
    const roas = calculateRoas({ adSpend: 25000, revenue: 100000, profitMarginPercent: 40 });
    expect(roas.ok).toBe(true);
    expect(roas.roasMultiple).toBeCloseTo(4, 4);
    expect(roas.breakEvenRoas).toBeCloseTo(2.5, 4);
    expect(roas.estimatedGrossProfit).toBeCloseTo(15000, 2);
    expect(calculateRoas({ adSpend: 0, revenue: 100 }).ok).toBe(false);

    const cpc = calculateCpc({ adSpend: 15000, clicks: 600, impressions: 30000, targetBudget: 50000 });
    expect(cpc.ok).toBe(true);
    expect(cpc.cpc).toBeCloseTo(25, 4);
    expect(cpc.ctrPercent).toBeCloseTo(2, 4);
    expect(cpc.cpm).toBeCloseTo(500, 4);
    expect(cpc.projectedClicksAtBudget).toBe(2000);
    expect(calculateCpc({ adSpend: 100, clicks: 50, impressions: 10 }).ok).toBe(false);

    const plan = calculateCampaignPlan({
      monthlyBudget: 50000,
      expectedCpc: 25,
      landingConversionRatePercent: 4,
      leadToCustomerRatePercent: 15,
      averageOrderValue: 12000,
    });
    expect(plan.ok).toBe(true);
    expect(plan.projectedClicks).toBeCloseTo(2000, 4);
    expect(plan.projectedLeads).toBeCloseTo(80, 4);
    expect(plan.projectedCpl).toBeCloseTo(625, 4);
    expect(plan.projectedCustomers).toBeCloseTo(12, 4);
    expect(plan.projectedRevenue).toBeCloseTo(144000, 2);
    expect(plan.projectedRoas).toBeCloseTo(2.88, 4);
  });

  it('blocks insecure or private webhook destinations and signs valid HTTPS webhooks', async () => {
    expect(isSafeWebhookUrl('http://hooks.example.com/in')).toBe(false);
    expect(isSafeWebhookUrl('https://localhost/hook')).toBe(false);
    expect(isSafeWebhookUrl('https://127.0.0.1/hook')).toBe(false);
    expect(isSafeWebhookUrl('https://192.168.1.10/hook')).toBe(false);
    expect(isSafeWebhookUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeWebhookUrl('https://hooks.zapier.com/hooks/catch/123/abc')).toBe(true);

    let capturedSig = '';
    const res = await dispatchSignedWebhook({
      url: 'https://hooks.example.com/endpoint',
      signingSecret: 'super-secret-signing-key-value',
      eventType: 'lead.created',
      payload: { leadId: 'lead_1' },
      fetchImpl: async (_u, init) => {
        capturedSig = String((init?.headers as Record<string, string>)?.['x-am-signature-sha256'] ?? '');
        return new Response('ok', { status: 200 });
      },
    });
    expect(res.ok).toBe(true);
    expect(capturedSig).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('Phase 8 SEO & launch readiness checks', () => {
  it('excludes admin, api, and thank-you paths in robots.txt and sitemap config', () => {
    const robots = readFileSync(path.join(root, 'public/robots.txt'), 'utf-8');
    expect(robots).toContain('Disallow: /admin/');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Disallow: /thank-you/');

    const astroConfig = readFileSync(path.join(root, 'astro.config.mjs'), 'utf-8');
    expect(astroConfig).toContain("'/admin/'");
    expect(astroConfig).toContain("'/thank-you/'");
    expect(astroConfig).toContain("'/preview/'");
  });
});
