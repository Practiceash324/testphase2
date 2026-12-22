import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import type { AdminModuleDefinition } from '../../security/rbac';

interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  roles: string[];
  permissions: string[];
  totpEnabled: boolean;
}

interface AdminDashboardProps {
  user: AuthenticatedUser;
  sessionId: string;
  modules: AdminModuleDefinition[];
}

interface OverviewData {
  counts: {
    leads: number;
    newLeads: number;
    submissions: number;
    activeForms: number;
    blogPosts: number;
    pendingComments: number;
    mediaAssets: number;
    newsletterSubscribers: number;
    adminUsers: number;
    activeSessions: number;
  };
  bindings: {
    d1Configured: boolean;
    r2Configured: boolean;
    turnstileConfigured: boolean;
    emailConfigured: boolean;
    sessionSecretConfigured: boolean;
  };
  recentAudit: Array<{
    id: string;
    actor_email: string | null;
    action: string;
    resource_type: string;
    created_at: string;
  }>;
}

interface TeamMember {
  id: string;
  email: string;
  display_name: string;
  status: 'invited' | 'active' | 'suspended' | 'deactivated';
  totp_enabled: number;
  last_login_at: string | null;
  created_at: string;
  roles: string[];
}

interface RoleOption {
  slug: string;
  name: string;
  description: string;
}

interface SessionItem {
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

interface AuditLogItem {
  id: string;
  actor_email: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata_json: string;
  created_at: string;
}

interface ModuleSectionData {
  title: string;
  rows: Array<Record<string, unknown>>;
}

interface GenericModuleData {
  module: AdminModuleDefinition;
  reserved?: boolean;
  sections: ModuleSectionData[];
}

const MODULE_GROUPS = ['Core', 'Content', 'Growth', 'Administration', 'Reserved'] as const;

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRoleLabel(role: string): string {
  return role
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return formatDate(value);
  }
  return String(value);
}

export default function AdminDashboard({ user, sessionId, modules }: AdminDashboardProps) {
  const [activeModuleId, setActiveModuleId] = useState<string>(modules[0]?.id ?? 'overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [availableRoles, setAvailableRoles] = useState<RoleOption[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [moduleData, setModuleData] = useState<GenericModuleData | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('editor');
  const [submitting, setSubmitting] = useState(false);

  const activeModule = useMemo(
    () => modules.find((m) => m.id === activeModuleId) ?? modules[0],
    [modules, activeModuleId],
  );

  const isOwner = user.roles.includes('owner');

  const loadModule = useCallback(async (modId: string) => {
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      if (modId === 'overview') {
        const res = await fetch('/api/admin/overview/');
        if (res.status === 401) {
          window.location.href = '/admin/login/';
          return;
        }
        const data = (await res.json()) as OverviewData & { message?: string };
        if (!res.ok) throw new Error(data.message ?? 'Could not load overview metrics.');
        setOverview(data);
      } else if (modId === 'team') {
        const res = await fetch('/api/admin/team/');
        if (res.status === 401) {
          window.location.href = '/admin/login/';
          return;
        }
        const data = (await res.json()) as {
          users: TeamMember[];
          availableRoles: RoleOption[];
          message?: string;
        };
        if (!res.ok) throw new Error(data.message ?? 'Could not load team directory.');
        setTeam(data.users);
        setAvailableRoles(data.availableRoles);
      } else if (modId === 'security') {
        const [sesRes, audRes] = await Promise.all([
          fetch('/api/admin/sessions/'),
          fetch('/api/admin/audit-logs/'),
        ]);
        if (sesRes.status === 401 || audRes.status === 401) {
          window.location.href = '/admin/login/';
          return;
        }
        const sesData = (await sesRes.json()) as {
          sessions: SessionItem[];
          message?: string;
        };
        const audData = (await audRes.json()) as {
          logs: AuditLogItem[];
          message?: string;
        };
        if (!sesRes.ok) throw new Error(sesData.message ?? 'Could not load sessions.');
        if (!audRes.ok) throw new Error(audData.message ?? 'Could not load audit logs.');
        setSessions(sesData.sessions);
        setAuditLogs(audData.logs);
      } else {
        const res = await fetch(`/api/admin/modules/${encodeURIComponent(modId)}/`);
        if (res.status === 401) {
          window.location.href = '/admin/login/';
          return;
        }
        const data = (await res.json()) as GenericModuleData & { message?: string };
        if (!res.ok) throw new Error(data.message ?? 'Could not load module data.');
        setModuleData(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this section.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModule(activeModuleId);
  }, [activeModuleId, loadModule]);

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout/', { method: 'POST' });
    } finally {
      window.location.href = '/admin/login/';
    }
  }

  async function handleInvite(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/team/invite/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          displayName: inviteName.trim(),
          roleSlug: inviteRole,
        }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(data.message ?? 'Could not invite team member.');
      setFeedback(data.message ?? 'Team member invited.');
      setInviteEmail('');
      setInviteName('');
      await loadModule('team');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleChange(userId: string, roleSlug: string) {
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/team/role/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId, roleSlug }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(data.message ?? 'Could not change role.');
      setFeedback(`Updated role to ${formatRoleLabel(roleSlug)}.`);
      await loadModule('team');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    }
  }

  async function handleStatusChange(
    userId: string,
    status: 'active' | 'suspended' | 'deactivated',
  ) {
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/team/status/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId, status }),
      });
      const data = (await res.json()) as { message?: string; sessionsRevoked?: boolean };
      if (!res.ok) throw new Error(data.message ?? 'Could not update status.');
      setFeedback(
        data.sessionsRevoked
          ? `Account marked ${status} and active sessions revoked.`
          : `Account marked ${status}.`,
      );
      await loadModule('team');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  async function handleRevokeSession(targetSessionId: string) {
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/sessions/revoke/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: targetSessionId }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(data.message ?? 'Could not revoke session.');
      setFeedback('Session revoked.');
      if (targetSessionId === sessionId) {
        window.location.href = '/admin/login/';
        return;
      }
      await loadModule('security');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revocation failed.');
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTeam = useMemo(() => {
    if (!normalizedQuery) return team;
    return team.filter(
      (u) =>
        u.email.toLowerCase().includes(normalizedQuery) ||
        u.display_name.toLowerCase().includes(normalizedQuery) ||
        u.roles.some((r) => r.toLowerCase().includes(normalizedQuery)),
    );
  }, [team, normalizedQuery]);

  const filteredAuditLogs = useMemo(() => {
    if (!normalizedQuery) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.action.toLowerCase().includes(normalizedQuery) ||
        (log.actor_email ?? '').toLowerCase().includes(normalizedQuery) ||
        log.resource_type.toLowerCase().includes(normalizedQuery),
    );
  }, [auditLogs, normalizedQuery]);

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
        <div>
          <p className="font-[var(--font-display)] text-base font-semibold tracking-tight text-[var(--color-text)]">
            Ashish Mishra
          </p>
          <p className="font-[var(--font-mono)] text-[11px] uppercase tracking-[0.08em] text-[var(--color-text-subtle)]">
            Admin Console
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-muted)] lg:hidden cursor-pointer"
        >
          Close
        </button>
      </div>

      <nav aria-label="Admin modules" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {MODULE_GROUPS.map((group) => {
          const groupModules = modules.filter((m) => m.group === group);
          if (groupModules.length === 0) return null;
          return (
            <div key={group}>
              <p className="mb-1.5 px-2.5 font-[var(--font-mono)] text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--color-text-subtle)]">
                {group}
              </p>
              <ul className="space-y-0.5">
                {groupModules.map((mod) => {
                  const isActive = mod.id === activeModuleId;
                  return (
                    <li key={mod.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModuleId(mod.id);
                          setSearchQuery('');
                          setMobileMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-[var(--radius-md)] px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[var(--color-accent-soft)] font-semibold text-[var(--color-accent)]'
                            : 'font-normal text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text)]'
                        }`}
                      >
                        <span className="truncate">{mod.label}</span>
                        {mod.group === 'Reserved' && (
                          <span className="font-[var(--font-mono)] text-[10px] text-[var(--color-text-subtle)]">
                            Soon
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-[var(--color-border)] px-5 py-3.5 text-xs text-[var(--color-text-subtle)]">
        <a href="/" className="hover:text-[var(--color-text)] underline underline-offset-4">
          View public website
        </a>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface)] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/35"
          />
          <aside className="relative z-10 h-full w-72 max-w-[82vw] border-r border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium text-[var(--color-text)] lg:hidden cursor-pointer"
            >
              Menu
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-[var(--color-text-subtle)] sm:inline">Admin</span>
              <span className="hidden text-[var(--color-text-subtle)] sm:inline">/</span>
              <span className="truncate font-semibold text-[var(--color-text)]">
                {activeModule?.label ?? 'Overview'}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter current view..."
              aria-label="Filter current view"
              className="hidden w-52 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-subtle)] focus:border-[var(--color-accent)] focus:outline-none md:block"
            />

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((open) => !open)}
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm text-[var(--color-text)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
              >
                <span className="max-w-[140px] truncate font-medium">{user.displayName}</span>
                <span className="hidden font-[var(--font-mono)] text-[11px] text-[var(--color-text-subtle)] sm:inline">
                  {user.roles.map(formatRoleLabel).join(', ')}
                </span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-[var(--shadow-md)]">
                  <div className="border-b border-[var(--color-border)] px-3 py-2 text-xs">
                    <p className="font-semibold text-[var(--color-text)] truncate">{user.displayName}</p>
                    <p className="text-[var(--color-text-subtle)] truncate">{user.email}</p>
                    <p className="mt-1 font-[var(--font-mono)] text-[10px] uppercase tracking-[0.06em] text-[var(--color-text-subtle)]">
                      2FA: {user.totpEnabled ? 'Enabled' : 'Not configured'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 w-full rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col gap-2 border-b border-[var(--color-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-text)]">
                {activeModule?.label ?? 'Overview'}
              </h1>
              <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                {activeModule?.description}
              </p>
            </div>
            {activeModule?.phaseNote && (
              <p className="font-[var(--font-mono)] text-xs text-[var(--color-text-subtle)]">
                {activeModule.phaseNote}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-[var(--radius-md)] border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              {error}
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className="mb-5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-accent-soft)] px-4 py-3 text-sm text-[var(--color-text)]"
            >
              {feedback}
            </div>
          )}

          {loading ? (
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-text-subtle)]">
              Loading live data from D1...
            </div>
          ) : activeModuleId === 'overview' && overview ? (
            <div className="space-y-8">
              <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { label: 'Total Leads', value: overview.counts.leads },
                  { label: 'New Leads', value: overview.counts.newLeads },
                  { label: 'Active Forms', value: overview.counts.activeForms },
                  { label: 'Form Submissions', value: overview.counts.submissions },
                  { label: 'Blog Articles', value: overview.counts.blogPosts },
                  { label: 'Pending Comments', value: overview.counts.pendingComments },
                  { label: 'Newsletter Subscribers', value: overview.counts.newsletterSubscribers },
                  { label: 'Active Sessions', value: overview.counts.activeSessions },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-5"
                  >
                    <p className="text-xs font-medium text-[var(--color-text-subtle)]">
                      {metric.label}
                    </p>
                    <p className="mt-2 font-[var(--font-display)] text-3xl font-semibold tabular-nums tracking-tight text-[var(--color-text)]">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </section>

              <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="border-b border-[var(--color-border)] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text)]">
                    Environment Bindings
                  </h2>
                </div>
                <dl className="divide-y divide-[var(--color-border)] text-sm">
                  {[
                    { name: 'Cloudflare D1 Database', ok: overview.bindings.d1Configured },
                    { name: 'Cloudflare R2 Storage', ok: overview.bindings.r2Configured },
                    { name: 'Cloudflare Turnstile', ok: overview.bindings.turnstileConfigured },
                    { name: 'Transactional Email (Resend)', ok: overview.bindings.emailConfigured },
                    { name: 'Session Hashing Salt', ok: overview.bindings.sessionSecretConfigured },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center justify-between px-5 py-3">
                      <dt className="text-[var(--color-text-muted)]">{item.name}</dt>
                      <dd
                        className={`font-[var(--font-mono)] text-xs ${
                          item.ok ? 'text-emerald-700' : 'text-[var(--color-text-subtle)]'
                        }`}
                      >
                        {item.ok ? 'Configured' : 'Pending setup'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              {overview.recentAudit.length > 0 && (
                <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <div className="border-b border-[var(--color-border)] px-5 py-3.5">
                    <h2 className="text-sm font-semibold text-[var(--color-text)]">
                      Recent Audit Activity
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs uppercase tracking-[0.06em] text-[var(--color-text-subtle)]">
                        <tr>
                          <th className="px-5 py-2.5 font-medium">Action</th>
                          <th className="px-5 py-2.5 font-medium">Actor</th>
                          <th className="px-5 py-2.5 font-medium">Resource</th>
                          <th className="px-5 py-2.5 font-medium">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {overview.recentAudit.map((row) => (
                          <tr key={row.id}>
                            <td className="px-5 py-3 font-[var(--font-mono)] text-xs text-[var(--color-text)]">
                              {row.action}
                            </td>
                            <td className="px-5 py-3 text-[var(--color-text-muted)]">
                              {row.actor_email ?? 'system'}
                            </td>
                            <td className="px-5 py-3 text-[var(--color-text-subtle)]">
                              {row.resource_type}
                            </td>
                            <td className="px-5 py-3 tabular-nums text-[var(--color-text-subtle)]">
                              {formatDate(row.created_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          ) : activeModuleId === 'team' ? (
            <div className="space-y-6">
              <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
                <h2 className="text-sm font-semibold text-[var(--color-text)]">
                  Invite Team Member
                </h2>
                <p className="mt-1 text-xs text-[var(--color-text-subtle)]">
                  New accounts are created as passwordless invited users and receive a one-time activation link.
                </p>
                <form
                  onSubmit={handleInvite}
                  className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4"
                >
                  <input
                    type="text"
                    required
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Full name"
                    className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="email@domain.com"
                    className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    aria-label="Role"
                    className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none"
                  >
                    {(availableRoles.length > 0
                      ? availableRoles
                      : [
                          { slug: 'admin', name: 'Admin', description: '' },
                          { slug: 'editor', name: 'Editor', description: '' },
                          { slug: 'lead_manager', name: 'Lead Manager', description: '' },
                          { slug: 'moderator', name: 'Moderator', description: '' },
                          { slug: 'analyst', name: 'Analyst', description: '' },
                        ]
                    )
                      .filter((r) => isOwner || r.slug !== 'owner')
                      .map((r) => (
                        <option key={r.slug} value={r.slug}>
                          {r.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-[var(--color-accent-contrast)] hover:bg-[var(--color-accent-hover)] disabled:opacity-55 cursor-pointer"
                  >
                    {submitting ? 'Inviting...' : 'Send Invite'}
                  </button>
                </form>
              </section>

              <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="border-b border-[var(--color-border)] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text)]">
                    Team Directory ({filteredTeam.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs uppercase tracking-[0.06em] text-[var(--color-text-subtle)]">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">Member</th>
                        <th className="px-5 py-2.5 font-medium">Role</th>
                        <th className="px-5 py-2.5 font-medium">Status</th>
                        <th className="px-5 py-2.5 font-medium">Last Login</th>
                        <th className="px-5 py-2.5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {filteredTeam.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-5 py-8 text-center text-[var(--color-text-subtle)]">
                            No matching team members.
                          </td>
                        </tr>
                      ) : (
                        filteredTeam.map((member) => {
                          const currentRole = member.roles[0] ?? 'analyst';
                          const targetIsOwner = member.roles.includes('owner');
                          const lockedForActor = targetIsOwner && !isOwner;
                          return (
                            <tr key={member.id}>
                              <td className="px-5 py-3">
                                <p className="font-medium text-[var(--color-text)]">{member.display_name}</p>
                                <p className="text-xs text-[var(--color-text-subtle)]">{member.email}</p>
                              </td>
                              <td className="px-5 py-3">
                                <select
                                  value={currentRole}
                                  disabled={lockedForActor}
                                  aria-label={`Role for ${member.email}`}
                                  onChange={(e) => void handleRoleChange(member.id, e.target.value)}
                                  className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs text-[var(--color-text)] disabled:opacity-55"
                                >
                                  {availableRoles
                                    .filter((r) => isOwner || r.slug !== 'owner' || r.slug === currentRole)
                                    .map((r) => (
                                      <option key={r.slug} value={r.slug}>
                                        {r.name}
                                      </option>
                                    ))}
                                </select>
                              </td>
                              <td className="px-5 py-3 font-[var(--font-mono)] text-xs capitalize text-[var(--color-text-muted)]">
                                {member.status}
                              </td>
                              <td className="px-5 py-3 tabular-nums text-xs text-[var(--color-text-subtle)]">
                                {formatDate(member.last_login_at)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                {!lockedForActor && (
                                  <div className="inline-flex items-center gap-2 text-xs">
                                    {member.status !== 'active' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleStatusChange(member.id, 'active')}
                                        className="font-medium text-[var(--color-accent)] hover:underline cursor-pointer"
                                      >
                                        Activate
                                      </button>
                                    )}
                                    {member.status === 'active' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleStatusChange(member.id, 'suspended')}
                                        className="font-medium text-amber-700 hover:underline cursor-pointer"
                                      >
                                        Suspend
                                      </button>
                                    )}
                                    {member.status !== 'deactivated' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleStatusChange(member.id, 'deactivated')}
                                        className="font-medium text-red-700 hover:underline cursor-pointer"
                                      >
                                        Deactivate
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : activeModuleId === 'security' ? (
            <div className="space-y-6">
              <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="border-b border-[var(--color-border)] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text)]">
                    Active &amp; Recent Sessions
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs uppercase tracking-[0.06em] text-[var(--color-text-subtle)]">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">Account</th>
                        <th className="px-5 py-2.5 font-medium">Status</th>
                        <th className="px-5 py-2.5 font-medium">Last Seen</th>
                        <th className="px-5 py-2.5 font-medium">Expires</th>
                        <th className="px-5 py-2.5 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {sessions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-5 py-8 text-center text-[var(--color-text-subtle)]">
                            No sessions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        sessions.map((ses) => {
                          const isRevoked = Boolean(ses.revoked_at);
                          const isCurrent = ses.id === sessionId;
                          return (
                            <tr key={ses.id}>
                              <td className="px-5 py-3">
                                <p className="font-medium text-[var(--color-text)]">
                                  {ses.display_name}{' '}
                                  {isCurrent && (
                                    <span className="font-[var(--font-mono)] text-[10px] text-[var(--color-accent)]">
                                      (this device)
                                    </span>
                                  )}
                                </p>
                                <p className="text-xs text-[var(--color-text-subtle)]">{ses.email}</p>
                              </td>
                              <td className="px-5 py-3 font-[var(--font-mono)] text-xs text-[var(--color-text-muted)]">
                                {isRevoked ? 'Revoked' : 'Active'}
                              </td>
                              <td className="px-5 py-3 tabular-nums text-xs text-[var(--color-text-subtle)]">
                                {formatDate(ses.last_seen_at)}
                              </td>
                              <td className="px-5 py-3 tabular-nums text-xs text-[var(--color-text-subtle)]">
                                {formatDate(ses.expires_at)}
                              </td>
                              <td className="px-5 py-3 text-right">
                                {!isRevoked && (
                                  <button
                                    type="button"
                                    onClick={() => void handleRevokeSession(ses.id)}
                                    className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                                  >
                                    Revoke
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="border-b border-[var(--color-border)] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[var(--color-text)]">
                    Audit Logs ({filteredAuditLogs.length})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs uppercase tracking-[0.06em] text-[var(--color-text-subtle)]">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">Action</th>
                        <th className="px-5 py-2.5 font-medium">Actor</th>
                        <th className="px-5 py-2.5 font-medium">Resource</th>
                        <th className="px-5 py-2.5 font-medium">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {filteredAuditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-5 py-8 text-center text-[var(--color-text-subtle)]">
                            No audit entries match this filter.
                          </td>
                        </tr>
                      ) : (
                        filteredAuditLogs.map((log) => (
                          <tr key={log.id}>
                            <td className="px-5 py-3 font-[var(--font-mono)] text-xs text-[var(--color-text)]">
                              {log.action}
                            </td>
                            <td className="px-5 py-3 text-xs text-[var(--color-text-muted)]">
                              {log.actor_email ?? 'system'}
                            </td>
                            <td className="px-5 py-3 text-xs text-[var(--color-text-subtle)]">
                              {log.resource_type}
                            </td>
                            <td className="px-5 py-3 tabular-nums text-xs text-[var(--color-text-subtle)]">
                              {formatDate(log.created_at)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : moduleData ? (
            <div className="space-y-6">
              {moduleData.sections.map((section) => {
                const columns = section.rows.length > 0 ? Object.keys(section.rows[0] ?? {}) : [];
                return (
                  <section
                    key={section.title}
                    className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)]"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-3.5">
                      <h2 className="text-sm font-semibold text-[var(--color-text)]">
                        {section.title}
                      </h2>
                      <span className="font-[var(--font-mono)] text-xs tabular-nums text-[var(--color-text-subtle)]">
                        {section.rows.length} rows
                      </span>
                    </div>

                    {section.rows.length === 0 ? (
                      <div className="px-5 py-8 text-sm text-[var(--color-text-subtle)]">
                        No records stored yet in this table.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs uppercase tracking-[0.06em] text-[var(--color-text-subtle)]">
                            <tr>
                              {columns.map((col) => (
                                <th key={col} className="px-5 py-2.5 font-medium whitespace-nowrap">
                                  {col.replace(/_/g, ' ')}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border)]">
                            {section.rows
                              .filter((row) => {
                                if (!normalizedQuery) return true;
                                return Object.values(row).some((val) =>
                                  String(val ?? '').toLowerCase().includes(normalizedQuery),
                                );
                              })
                              .map((row, idx) => (
                                <tr key={String(row.id ?? row.slug ?? row.key ?? idx)}>
                                  {columns.map((col) => (
                                    <td
                                      key={col}
                                      className="px-5 py-3 text-xs text-[var(--color-text-muted)] whitespace-nowrap"
                                    >
                                      {formatCellValue(row[col])}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
