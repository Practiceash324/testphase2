import type { D1DatabaseLike } from '../db/types';
import { AppError } from '../db/errors';
import { generateId } from '../db/client';
import {
  findUserById,
  getUserRolesAndPermissions,
} from '../db/repositories/users';
import { randomTokenBase64Url, sha256Hex } from './crypto';
import { hasPermission, type PermissionKey } from './rbac';

export const SESSION_COOKIE_NAME = 'am_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const CHALLENGE_TTL_SECONDS = 60 * 15; // 15 minutes

export interface AuthenticatedContext {
  readonly sessionId: string;
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
  readonly totpEnabled: boolean;
}

export function parseCookieHeader(header: string | null): Record<string, string> {
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

export function getSessionTokenFromRequest(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  return cookies[SESSION_COOKIE_NAME] ?? null;
}

export function buildSessionCookie(token: string, isSecure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(isSecure = true): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Verify Origin matches Host/X-Forwarded-Host on state-changing requests (CSRF protection).
 */
export function verifySameOriginCsrf(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const origin = request.headers.get('origin');
  const expectedHost =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ??
    request.headers.get('host')?.trim();

  if (!origin) {
    // Allow explicit API clients presenting Authorization Bearer token without cookies
    const hasBearer = request.headers.get('authorization')?.toLowerCase().startsWith('bearer ');
    if (hasBearer) return;
    throw new AppError('CSRF_CHECK_FAILED', 'Missing Origin header.', 403, true);
  }

  let originHost = '';
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new AppError('CSRF_CHECK_FAILED', 'Invalid Origin header.', 403, true);
  }

  if (!expectedHost || originHost !== expectedHost) {
    throw new AppError('CSRF_CHECK_FAILED', 'Cross-origin request rejected.', 403, true);
  }
}

export async function createAuthChallenge(
  db: D1DatabaseLike,
  input: {
    userId: string | null;
    email: string;
    purpose: 'magic_link' | 'invite' | 'password_reset' | 'email_verify';
    ttlSeconds?: number;
  },
): Promise<{ rawToken: string; expiresAt: string; challengeId: string }> {
  const challengeId = generateId('chg');
  const rawToken = randomTokenBase64Url(32);
  const tokenHash = await sha256Hex(rawToken);
  const ttl = input.ttlSeconds ?? CHALLENGE_TTL_SECONDS;
  const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

  await db
    .prepare(
      `INSERT INTO auth_challenges (id, user_id, email, purpose, token_hash, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(challengeId, input.userId, input.email.toLowerCase().trim(), input.purpose, tokenHash, expiresAt)
    .run();

  return { rawToken, expiresAt, challengeId };
}

export async function consumeAuthChallenge(
  db: D1DatabaseLike,
  rawToken: string,
  expectedPurposes: readonly ('magic_link' | 'invite' | 'password_reset' | 'email_verify')[],
): Promise<{ id: string; user_id: string | null; email: string; purpose: string } | null> {
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();

  const row = await db
    .prepare(
      `SELECT id, user_id, email, purpose, expires_at, consumed_at
       FROM auth_challenges
       WHERE token_hash = ?
       LIMIT 1`,
    )
    .bind(tokenHash)
    .first<{
      id: string;
      user_id: string | null;
      email: string;
      purpose: string;
      expires_at: string;
      consumed_at: string | null;
    }>();

  if (!row) return null;
  if (row.consumed_at) return null;
  if (row.expires_at <= nowIso) return null;
  if (!expectedPurposes.includes(row.purpose as never)) return null;

  const updateRes = await db
    .prepare(
      `UPDATE auth_challenges
       SET consumed_at = ?
       WHERE id = ? AND consumed_at IS NULL`,
    )
    .bind(nowIso, row.id)
    .run();

  if ((updateRes.meta?.changes ?? 0) === 0) return null;
  return { id: row.id, user_id: row.user_id, email: row.email, purpose: row.purpose };
}

export async function createSession(
  db: D1DatabaseLike,
  input: {
    userId: string;
    ipHash?: string | null;
    userAgent?: string | null;
  },
): Promise<{ sessionId: string; rawToken: string; expiresAt: string }> {
  const sessionId = generateId('ses');
  const rawToken = randomTokenBase64Url(32);
  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  await db
    .prepare(
      `INSERT INTO sessions (id, user_id, token_hash, ip_hash, user_agent, expires_at, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      sessionId,
      input.userId,
      tokenHash,
      input.ipHash ?? null,
      (input.userAgent ?? '').slice(0, 240) || null,
      expiresAt,
      nowIso,
      nowIso,
    )
    .run();

  await db
    .prepare(`UPDATE admin_users SET last_login_at = ?, updated_at = ? WHERE id = ?`)
    .bind(nowIso, nowIso, input.userId)
    .run();

  return { sessionId, rawToken, expiresAt };
}

export async function getAuthenticatedContext(
  db: D1DatabaseLike,
  request: Request,
): Promise<AuthenticatedContext | null> {
  const rawToken = getSessionTokenFromRequest(request);
  if (!rawToken) return null;

  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();

  const session = await db
    .prepare(
      `SELECT id, user_id, expires_at, revoked_at
       FROM sessions
       WHERE token_hash = ?
       LIMIT 1`,
    )
    .bind(tokenHash)
    .first<{ id: string; user_id: string; expires_at: string; revoked_at: string | null }>();

  if (!session || session.revoked_at || session.expires_at <= nowIso) {
    return null;
  }

  const user = await findUserById(db, session.user_id);
  if (!user || user.status !== 'active') {
    return null;
  }

  const { roles, permissions } = await getUserRolesAndPermissions(db, user.id);

  // Update last_seen lazily (lightweight single update)
  await db
    .prepare(`UPDATE sessions SET last_seen_at = ? WHERE id = ?`)
    .bind(nowIso, session.id)
    .run();

  return {
    sessionId: session.id,
    userId: user.id,
    email: user.email,
    displayName: user.display_name,
    roles,
    permissions,
    totpEnabled: user.totp_enabled === 1,
  };
}

export async function requireAuth(
  db: D1DatabaseLike,
  request: Request,
): Promise<AuthenticatedContext> {
  const ctx = await getAuthenticatedContext(db, request);
  if (!ctx) {
    throw new AppError('UNAUTHORIZED', 'Authentication required.', 401, true);
  }
  return ctx;
}

export async function requirePermission(
  db: D1DatabaseLike,
  request: Request,
  permission: PermissionKey,
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth(db, request);
  if (!hasPermission(ctx.permissions, permission)) {
    throw new AppError(
      'FORBIDDEN',
      'You do not have permission to perform this action.',
      403,
      true,
    );
  }
  return ctx;
}
