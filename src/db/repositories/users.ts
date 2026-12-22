import type { D1DatabaseLike } from '../types';
import { generateId } from '../client';

export interface AdminUserRecord {
  id: string;
  email: string;
  display_name: string;
  status: 'invited' | 'active' | 'suspended' | 'deactivated';
  auth_method: 'passwordless' | 'passkey' | 'hybrid';
  totp_enabled: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminUserWithRoles extends AdminUserRecord {
  roles: string[];
}

export interface SessionSummary {
  id: string;
  user_id: string;
  email: string;
  display_name: string;
  user_agent: string | null;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
  last_seen_at: string;
}

export interface AuditLogRow {
  id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata_json: string;
  created_at: string;
}

export async function findUserByEmail(
  db: D1DatabaseLike,
  email: string,
): Promise<AdminUserRecord | null> {
  return db
    .prepare(
      `SELECT id, email, display_name, status, auth_method, totp_enabled,
              last_login_at, created_at, updated_at
       FROM admin_users WHERE email = ? LIMIT 1`,
    )
    .bind(email.toLowerCase().trim())
    .first<AdminUserRecord>();
}

export async function findUserById(
  db: D1DatabaseLike,
  userId: string,
): Promise<AdminUserRecord | null> {
  return db
    .prepare(
      `SELECT id, email, display_name, status, auth_method, totp_enabled,
              last_login_at, created_at, updated_at
       FROM admin_users WHERE id = ? LIMIT 1`,
    )
    .bind(userId)
    .first<AdminUserRecord>();
}

export async function getUserTotpSecret(
  db: D1DatabaseLike,
  userId: string,
): Promise<string | null> {
  const row = await db
    .prepare(`SELECT totp_secret_encrypted FROM admin_users WHERE id = ? LIMIT 1`)
    .bind(userId)
    .first<{ totp_secret_encrypted: string | null }>();
  return row?.totp_secret_encrypted ?? null;
}

export async function countActiveOwners(db: D1DatabaseLike): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(DISTINCT u.id) AS count
       FROM admin_users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE r.slug = 'owner' AND u.status = 'active'`,
    )
    .first<{ count: number }>();
  return Number(row?.count ?? 0);
}

export async function getUserRolesAndPermissions(
  db: D1DatabaseLike,
  userId: string,
): Promise<{ roles: string[]; permissions: string[] }> {
  const roleRes = await db
    .prepare(
      `SELECT r.slug
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = ?
       ORDER BY r.slug ASC`,
    )
    .bind(userId)
    .all<{ slug: string }>();

  const permRes = await db
    .prepare(
      `SELECT DISTINCT p.key
       FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = ?
       ORDER BY p.key ASC`,
    )
    .bind(userId)
    .all<{ key: string }>();

  return {
    roles: roleRes.results.map((r) => r.slug),
    permissions: permRes.results.map((p) => p.key),
  };
}

export async function createOrInviteAdminUser(
  db: D1DatabaseLike,
  input: {
    email: string;
    displayName: string;
    roleSlug: string;
    status?: 'invited' | 'active';
    assignedBy?: string | null;
  },
): Promise<{ userId: string }> {
  const role = await db
    .prepare(`SELECT id FROM roles WHERE slug = ? LIMIT 1`)
    .bind(input.roleSlug)
    .first<{ id: string }>();

  if (!role) {
    throw new Error(`Unknown role: ${input.roleSlug}`);
  }

  const userId = generateId('usr');
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO admin_users (id, email, display_name, status, auth_method, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'passwordless', ?, ?)`,
    )
    .bind(userId, input.email.toLowerCase().trim(), input.displayName.trim(), input.status ?? 'invited', now, now)
    .run();

  await db
    .prepare(
      `INSERT OR IGNORE INTO user_roles (user_id, role_id, assigned_by, assigned_at)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(userId, role.id, input.assignedBy ?? null, now)
    .run();

  return { userId };
}

export async function replaceUserRole(
  db: D1DatabaseLike,
  userId: string,
  roleSlug: string,
  assignedBy: string,
): Promise<void> {
  const role = await db
    .prepare(`SELECT id FROM roles WHERE slug = ? LIMIT 1`)
    .bind(roleSlug)
    .first<{ id: string }>();
  if (!role) {
    throw new Error(`Unknown role: ${roleSlug}`);
  }

  await db.prepare(`DELETE FROM user_roles WHERE user_id = ?`).bind(userId).run();
  await db
    .prepare(
      `INSERT INTO user_roles (user_id, role_id, assigned_by, assigned_at)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(userId, role.id, assignedBy, new Date().toISOString())
    .run();
}

export async function updateUserStatus(
  db: D1DatabaseLike,
  userId: string,
  status: 'invited' | 'active' | 'suspended' | 'deactivated',
): Promise<void> {
  await db
    .prepare(`UPDATE admin_users SET status = ?, updated_at = ? WHERE id = ?`)
    .bind(status, new Date().toISOString(), userId)
    .run();
}

export async function listAdminUsersWithRoles(
  db: D1DatabaseLike,
): Promise<AdminUserWithRoles[]> {
  const usersRes = await db
    .prepare(
      `SELECT id, email, display_name, status, auth_method, totp_enabled,
              last_login_at, created_at, updated_at
       FROM admin_users
       ORDER BY created_at DESC`,
    )
    .all<AdminUserRecord>();

  const rolesRes = await db
    .prepare(
      `SELECT ur.user_id, r.slug
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id`,
    )
    .all<{ user_id: string; slug: string }>();

  const map = new Map<string, string[]>();
  for (const row of rolesRes.results) {
    const arr = map.get(row.user_id) ?? [];
    arr.push(row.slug);
    map.set(row.user_id, arr);
  }

  return usersRes.results.map((u) => ({
    ...u,
    roles: map.get(u.id) ?? [],
  }));
}

export async function listRecentSessions(
  db: D1DatabaseLike,
  limit = 50,
): Promise<SessionSummary[]> {
  const capped = Math.min(Math.max(limit, 1), 100);
  const res = await db
    .prepare(
      `SELECT s.id, s.user_id, u.email, u.display_name, s.user_agent,
              s.expires_at, s.revoked_at, s.created_at, s.last_seen_at
       FROM sessions s
       JOIN admin_users u ON u.id = s.user_id
       ORDER BY s.created_at DESC
       LIMIT ?`,
    )
    .bind(capped)
    .all<SessionSummary>();
  return res.results;
}

export async function revokeSessionById(
  db: D1DatabaseLike,
  sessionId: string,
): Promise<void> {
  await db
    .prepare(`UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`)
    .bind(new Date().toISOString(), sessionId)
    .run();
}

export async function revokeAllUserSessions(
  db: D1DatabaseLike,
  userId: string,
): Promise<void> {
  await db
    .prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
    .bind(new Date().toISOString(), userId)
    .run();
}

export async function listAuditLogs(
  db: D1DatabaseLike,
  limit = 100,
): Promise<AuditLogRow[]> {
  const capped = Math.min(Math.max(limit, 1), 200);
  const res = await db
    .prepare(
      `SELECT a.id, a.actor_user_id, u.email AS actor_email, a.action,
              a.resource_type, a.resource_id, a.metadata_json, a.created_at
       FROM audit_logs a
       LEFT JOIN admin_users u ON u.id = a.actor_user_id
       ORDER BY a.created_at DESC
       LIMIT ?`,
    )
    .bind(capped)
    .all<AuditLogRow>();
  return res.results;
}
