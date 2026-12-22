import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { D1DatabaseLike, D1StatementLike } from '../src/db/types';
import { createOrInviteAdminUser, revokeSessionById } from '../src/db/repositories/users';
import {
  consumeAuthChallenge,
  createAuthChallenge,
  createSession,
  getAuthenticatedContext,
  verifySameOriginCsrf,
} from '../src/security/auth';
import { generateTotpCode, verifyTotpCode } from '../src/security/totp';
import { getAccessibleModules, type SystemRoleSlug } from '../src/security/rbac';
import { GET as overviewGet } from '../src/pages/api/admin/overview';
import { GET as teamGet } from '../src/pages/api/admin/team/index';
import { POST as teamInvitePost } from '../src/pages/api/admin/team/invite';
import { POST as teamRolePost } from '../src/pages/api/admin/team/role';
import { POST as teamStatusPost } from '../src/pages/api/admin/team/status';
import { GET as sessionsGet } from '../src/pages/api/admin/sessions/index';
import { POST as sessionsRevokePost } from '../src/pages/api/admin/sessions/revoke';
import { GET as auditLogsGet } from '../src/pages/api/admin/audit-logs';
import { GET as moduleGet } from '../src/pages/api/admin/modules/[module]';
import { POST as verifyPost } from '../src/pages/api/auth/verify';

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
      env: {
        DB: d1,
        SESSION_SECRET: 'test-session-salt-value',
        SITE_URL: 'https://admin.example.test',
      },
    },
  };
}

async function seedUserWithSession(
  d1: D1DatabaseLike,
  roleSlug: SystemRoleSlug,
  email: string,
) {
  const { userId } = await createOrInviteAdminUser(d1, {
    email,
    displayName: `Test ${roleSlug}`,
    roleSlug,
    status: 'active',
  });
  const session = await createSession(d1, {
    userId,
    ipHash: 'test-ip-hash',
    userAgent: 'vitest',
  });
  return { userId, session };
}

function authedRequest(
  url: string,
  token: string,
  options: { method?: string; body?: unknown; origin?: string } = {},
): Request {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    authorization: `Bearer ${token}`,
    host: 'admin.example.test',
  };
  if (options.origin) headers.origin = options.origin;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  return new Request(url, {
    method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

describe('Phase 4 passwordless auth, sessions, TOTP & CSRF', () => {
  it('creates single-use magic-link challenges, hashes tokens, and rejects reuse/expiry', async () => {
    const { d1, raw } = createMigratedTestDb();
    const { userId } = await createOrInviteAdminUser(d1, {
      email: 'owner@example.test',
      displayName: 'Owner',
      roleSlug: 'owner',
      status: 'invited',
    });

    const ch = await createAuthChallenge(d1, {
      userId,
      email: 'owner@example.test',
      purpose: 'invite',
    });

    // Raw token must never appear in D1
    const stored = raw.prepare('SELECT token_hash FROM auth_challenges WHERE id = ?').get(ch.challengeId) as {
      token_hash: string;
    };
    expect(stored.token_hash).not.toBe(ch.rawToken);
    expect(stored.token_hash).toHaveLength(64);

    // First consume succeeds
    const first = await consumeAuthChallenge(d1, ch.rawToken, ['invite']);
    expect(first?.user_id).toBe(userId);

    // Reuse fails
    const second = await consumeAuthChallenge(d1, ch.rawToken, ['invite']);
    expect(second).toBeNull();

    // Expired challenge fails
    const expired = await createAuthChallenge(d1, {
      userId,
      email: 'owner@example.test',
      purpose: 'magic_link',
      ttlSeconds: -10,
    });
    expect(await consumeAuthChallenge(d1, expired.rawToken, ['magic_link'])).toBeNull();

    raw.close();
  });

  it('stores only SHA-256 hash of session tokens and enforces revocation', async () => {
    const { d1, raw } = createMigratedTestDb();
    const { session } = await seedUserWithSession(d1, 'owner', 'owner@example.test');

    const stored = raw.prepare('SELECT token_hash FROM sessions WHERE id = ?').get(session.sessionId) as {
      token_hash: string;
    };
    expect(stored.token_hash).not.toBe(session.rawToken);
    expect(stored.token_hash).toHaveLength(64);

    const req = authedRequest('https://admin.example.test/api/auth/me/', session.rawToken);
    const activeCtx = await getAuthenticatedContext(d1, req);
    expect(activeCtx?.roles).toEqual(['owner']);

    await revokeSessionById(d1, session.sessionId);
    const revokedCtx = await getAuthenticatedContext(d1, req);
    expect(revokedCtx).toBeNull();

    raw.close();
  });

  it('verifies RFC 6238 TOTP codes with ±1 step drift and rejects wrong codes', async () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const now = 1_760_000_000;
    const code = await generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(await verifyTotpCode(secret, code, now)).toBe(true);
    expect(await verifyTotpCode(secret, code, now + 29)).toBe(true);
    expect(await verifyTotpCode(secret, '000000', now + 10_000)).toBe(false);
  });

  it('enforces TOTP during /api/auth/verify without burning the link on missing code', async () => {
    const { d1, raw } = createMigratedTestDb();
    const secret = 'JBSWY3DPEHPK3PXP';
    const { userId } = await createOrInviteAdminUser(d1, {
      email: 'totp-owner@example.test',
      displayName: 'TOTP Owner',
      roleSlug: 'owner',
      status: 'active',
    });
    raw
      .prepare('UPDATE admin_users SET totp_enabled = 1, totp_secret_encrypted = ? WHERE id = ?')
      .run(secret, userId);

    const ch = await createAuthChallenge(d1, {
      userId,
      email: 'totp-owner@example.test',
      purpose: 'magic_link',
    });

    const locals = makeLocals(d1);
    const missingTotpRes = await verifyPost({
      request: new Request('https://admin.example.test/api/auth/verify/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'admin.example.test',
          origin: 'https://admin.example.test',
        },
        body: JSON.stringify({ token: ch.rawToken }),
      }),
      locals,
      url: new URL('https://admin.example.test/api/auth/verify/'),
    } as unknown as Parameters<typeof verifyPost>[0]);
    expect(missingTotpRes.status).toBe(401);
    const missingBody = (await missingTotpRes.json()) as { totpRequired?: boolean };
    expect(missingBody.totpRequired).toBe(true);

    // Same link still works when valid TOTP code is supplied
    const code = await generateTotpCode(secret);
    const okRes = await verifyPost({
      request: new Request('https://admin.example.test/api/auth/verify/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'admin.example.test',
          origin: 'https://admin.example.test',
        },
        body: JSON.stringify({ token: ch.rawToken, totpCode: code }),
      }),
      locals,
      url: new URL('https://admin.example.test/api/auth/verify/'),
    } as unknown as Parameters<typeof verifyPost>[0]);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('set-cookie')).toContain('HttpOnly');
    expect(okRes.headers.get('set-cookie')).toContain('Secure');
    expect(okRes.headers.get('set-cookie')).toContain('SameSite=Lax');

    raw.close();
  });

  it('rejects cross-origin POST requests via CSRF check and allows same-origin or Bearer', () => {
    const crossOrigin = new Request('https://admin.example.test/api/admin/team/invite/', {
      method: 'POST',
      headers: { host: 'admin.example.test', origin: 'https://evil.example' },
    });
    expect(() => verifySameOriginCsrf(crossOrigin)).toThrow(/Cross-origin/);

    const missingOrigin = new Request('https://admin.example.test/api/admin/team/invite/', {
      method: 'POST',
      headers: { host: 'admin.example.test' },
    });
    expect(() => verifySameOriginCsrf(missingOrigin)).toThrow(/Missing Origin/);

    const sameOrigin = new Request('https://admin.example.test/api/admin/team/invite/', {
      method: 'POST',
      headers: { host: 'admin.example.test', origin: 'https://admin.example.test' },
    });
    expect(() => verifySameOriginCsrf(sameOrigin)).not.toThrow();

    const bearer = new Request('https://admin.example.test/api/admin/team/invite/', {
      method: 'POST',
      headers: { host: 'admin.example.test', authorization: 'Bearer abc123' },
    });
    expect(() => verifySameOriginCsrf(bearer)).not.toThrow();
  });
});

describe('Phase 4 server-side RBAC matrix across all 6 roles', () => {
  it('fails closed with 401 when unauthenticated', async () => {
    const { d1, raw } = createMigratedTestDb();
    const locals = makeLocals(d1);
    const req = new Request('https://admin.example.test/api/admin/overview/');
    const res = await overviewGet({ request: req, locals } as unknown as Parameters<typeof overviewGet>[0]);
    expect(res.status).toBe(401);
    raw.close();
  });

  it('enforces exact server-side permissions for owner, admin, editor, lead_manager, moderator, and analyst', async () => {
    const { d1, raw } = createMigratedTestDb();
    const locals = makeLocals(d1);

    const owner = await seedUserWithSession(d1, 'owner', 'owner@example.test');
    const admin = await seedUserWithSession(d1, 'admin', 'admin@example.test');
    const editor = await seedUserWithSession(d1, 'editor', 'editor@example.test');
    const leadMgr = await seedUserWithSession(d1, 'lead_manager', 'leads@example.test');
    const moderator = await seedUserWithSession(d1, 'moderator', 'mod@example.test');
    const analyst = await seedUserWithSession(d1, 'analyst', 'analyst@example.test');

    // Overview allowed for all 6 roles
    for (const actor of [owner, admin, editor, leadMgr, moderator, analyst]) {
      const res = await overviewGet({
        request: authedRequest('https://admin.example.test/api/admin/overview/', actor.session.rawToken),
        locals,
      } as unknown as Parameters<typeof overviewGet>[0]);
      expect(res.status).toBe(200);
    }

    // Team management: owner & admin allowed (200), other 4 denied (403)
    for (const actor of [owner, admin]) {
      const res = await teamGet({
        request: authedRequest('https://admin.example.test/api/admin/team/', actor.session.rawToken),
        locals,
      } as unknown as Parameters<typeof teamGet>[0]);
      expect(res.status).toBe(200);
    }
    for (const actor of [editor, leadMgr, moderator, analyst]) {
      const res = await teamGet({
        request: authedRequest('https://admin.example.test/api/admin/team/', actor.session.rawToken),
        locals,
      } as unknown as Parameters<typeof teamGet>[0]);
      expect(res.status).toBe(403);
    }

    // Security center (sessions + audit logs): owner ONLY (admin and others get 403)
    const ownerSes = await sessionsGet({
      request: authedRequest('https://admin.example.test/api/admin/sessions/', owner.session.rawToken),
      locals,
      url: new URL('https://admin.example.test/api/admin/sessions/'),
    } as unknown as Parameters<typeof sessionsGet>[0]);
    expect(ownerSes.status).toBe(200);
    const ownerSesJson = (await ownerSes.json()) as { sessions: Array<Record<string, unknown>> };
    expect(ownerSesJson.sessions[0]).not.toHaveProperty('token_hash');
    expect(ownerSesJson.sessions[0]).not.toHaveProperty('ip_hash');

    for (const actor of [admin, editor, leadMgr, moderator, analyst]) {
      const sesRes = await sessionsGet({
        request: authedRequest('https://admin.example.test/api/admin/sessions/', actor.session.rawToken),
        locals,
        url: new URL('https://admin.example.test/api/admin/sessions/'),
      } as unknown as Parameters<typeof sessionsGet>[0]);
      expect(sesRes.status).toBe(403);

      const audRes = await auditLogsGet({
        request: authedRequest('https://admin.example.test/api/admin/audit-logs/', actor.session.rawToken),
        locals,
        url: new URL('https://admin.example.test/api/admin/audit-logs/'),
      } as unknown as Parameters<typeof auditLogsGet>[0]);
      expect(audRes.status).toBe(403);

      const revRes = await sessionsRevokePost({
        request: authedRequest('https://admin.example.test/api/admin/sessions/revoke/', actor.session.rawToken, {
          method: 'POST',
          body: { sessionId: owner.session.sessionId },
        }),
        locals,
      } as unknown as Parameters<typeof sessionsRevokePost>[0]);
      expect(revRes.status).toBe(403);
    }

    // Module-level matrix checks
    const checkMod = (token: string, mod: string) =>
      moduleGet({
        request: authedRequest(`https://admin.example.test/api/admin/modules/${mod}/`, token),
        locals,
        params: { module: mod },
      } as unknown as Parameters<typeof moduleGet>[0]);

    expect((await checkMod(editor.session.rawToken, 'blog')).status).toBe(200);
    expect((await checkMod(editor.session.rawToken, 'forms-leads')).status).toBe(403);

    expect((await checkMod(leadMgr.session.rawToken, 'forms-leads')).status).toBe(200);
    expect((await checkMod(leadMgr.session.rawToken, 'blog')).status).toBe(403);

    expect((await checkMod(moderator.session.rawToken, 'comments')).status).toBe(200);
    expect((await checkMod(moderator.session.rawToken, 'settings')).status).toBe(403);

    expect((await checkMod(analyst.session.rawToken, 'analytics')).status).toBe(200);
    expect((await checkMod(analyst.session.rawToken, 'forms-leads')).status).toBe(403);
    expect((await checkMod(analyst.session.rawToken, 'comments')).status).toBe(403);

    // Module helper visibility aligns with owner vs analyst
    expect(getAccessibleModules(['overview:read', 'analytics:read']).map((m) => m.id)).toEqual([
      'overview',
      'analytics',
      'academy',
    ]);

    raw.close();
  });

  it('prevents non-owners from inviting/editing owners, protects last owner, and revokes sessions on deactivate', async () => {
    const { d1, raw } = createMigratedTestDb();
    const locals = makeLocals(d1);

    const owner = await seedUserWithSession(d1, 'owner', 'owner@example.test');
    const admin = await seedUserWithSession(d1, 'admin', 'admin@example.test');
    const editor = await seedUserWithSession(d1, 'editor', 'editor@example.test');

    // Admin cannot invite an owner
    const badInvite = await teamInvitePost({
      request: authedRequest('https://admin.example.test/api/admin/team/invite/', admin.session.rawToken, {
        method: 'POST',
        body: { email: 'sneaky@example.test', displayName: 'Sneaky', roleSlug: 'owner' },
      }),
      locals,
      url: new URL('https://admin.example.test/api/admin/team/invite/'),
    } as unknown as Parameters<typeof teamInvitePost>[0]);
    expect(badInvite.status).toBe(403);

    // Admin cannot demote an owner
    const badRole = await teamRolePost({
      request: authedRequest('https://admin.example.test/api/admin/team/role/', admin.session.rawToken, {
        method: 'POST',
        body: { userId: owner.userId, roleSlug: 'editor' },
      }),
      locals,
    } as unknown as Parameters<typeof teamRolePost>[0]);
    expect(badRole.status).toBe(403);

    // Last active owner cannot demote or deactivate self
    const demoteLast = await teamRolePost({
      request: authedRequest('https://admin.example.test/api/admin/team/role/', owner.session.rawToken, {
        method: 'POST',
        body: { userId: owner.userId, roleSlug: 'admin' },
      }),
      locals,
    } as unknown as Parameters<typeof teamRolePost>[0]);
    expect(demoteLast.status).toBe(409);

    const deactivateLast = await teamStatusPost({
      request: authedRequest('https://admin.example.test/api/admin/team/status/', owner.session.rawToken, {
        method: 'POST',
        body: { userId: owner.userId, status: 'deactivated' },
      }),
      locals,
    } as unknown as Parameters<typeof teamStatusPost>[0]);
    expect(deactivateLast.status).toBe(409);

    // Deactivating editor revokes their active session immediately
    const deactivateEditor = await teamStatusPost({
      request: authedRequest('https://admin.example.test/api/admin/team/status/', admin.session.rawToken, {
        method: 'POST',
        body: { userId: editor.userId, status: 'deactivated' },
      }),
      locals,
    } as unknown as Parameters<typeof teamStatusPost>[0]);
    expect(deactivateEditor.status).toBe(200);

    const editorAfter = await getAuthenticatedContext(
      d1,
      authedRequest('https://admin.example.test/api/auth/me/', editor.session.rawToken),
    );
    expect(editorAfter).toBeNull();

    // Admin inviting valid editor succeeds even without email configured (keeps user record)
    const inviteOk = await teamInvitePost({
      request: authedRequest('https://admin.example.test/api/admin/team/invite/', admin.session.rawToken, {
        method: 'POST',
        body: { email: 'new-editor@example.test', displayName: 'New Editor', roleSlug: 'editor' },
      }),
      locals,
      url: new URL('https://admin.example.test/api/admin/team/invite/'),
    } as unknown as Parameters<typeof teamInvitePost>[0]);
    expect(inviteOk.status).toBe(201);

    raw.close();
  });
});
