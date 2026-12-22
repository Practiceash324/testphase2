/**
 * Core RBAC permission keys and module access matrix.
 * Mirrors rows inserted by 0002_seed_core_defaults.sql and enforced strictly server-side.
 */

export type SystemRoleSlug =
  | 'owner'
  | 'admin'
  | 'editor'
  | 'lead_manager'
  | 'moderator'
  | 'analyst';

export type PermissionKey =
  | 'overview:read'
  | 'forms:read'
  | 'forms:write'
  | 'leads:read'
  | 'leads:write'
  | 'leads:export'
  | 'blog:read'
  | 'blog:write'
  | 'comments:moderate'
  | 'pages:write'
  | 'pages:lock'
  | 'media:read'
  | 'media:write'
  | 'seo:write'
  | 'navigation:write'
  | 'newsletter:manage'
  | 'analytics:read'
  | 'tracking:write'
  | 'tools:write'
  | 'team:manage'
  | 'integrations:write'
  | 'security:manage'
  | 'settings:write';

export interface AdminModuleDefinition {
  readonly id: string;
  readonly label: string;
  readonly group: 'Core' | 'Content' | 'Growth' | 'Administration' | 'Reserved';
  readonly requiredPermission: PermissionKey;
  readonly description: string;
  readonly phaseNote?: string;
}

export const ADMIN_MODULES: readonly AdminModuleDefinition[] = [
  { id: 'overview', label: 'Overview', group: 'Core', requiredPermission: 'overview:read', description: 'Platform health, summary counts, and recent activity.' },
  { id: 'forms-leads', label: 'Forms & Leads', group: 'Core', requiredPermission: 'leads:read', description: 'Form templates, enquiries, lead statuses, notes, and exports.', phaseNote: 'Expanded form builder arrives in Phase 5.' },
  { id: 'blog', label: 'Blog Management', group: 'Content', requiredPermission: 'blog:read', description: 'Hybrid MDX and D1 articles, drafts, scheduling, and categories.', phaseNote: 'Full editor arrives in Phase 5.' },
  { id: 'comments', label: 'Comment Moderation', group: 'Content', requiredPermission: 'comments:moderate', description: 'Pending, approved, rejected, and spam comment queue.' },
  { id: 'pages', label: 'Page Management', group: 'Content', requiredPermission: 'pages:write', description: 'Page registry, section ordering, visibility, and lock status.', phaseNote: 'Visual section editor arrives in Phase 5.' },
  { id: 'content', label: 'Content Management', group: 'Content', requiredPermission: 'pages:write', description: 'Shared brand copy, testimonials, case-study slots, and CTAs.' },
  { id: 'media', label: 'Media Library', group: 'Content', requiredPermission: 'media:read', description: 'R2-backed images and PDF documents with public/private separation.' },
  { id: 'seo', label: 'SEO Management', group: 'Content', requiredPermission: 'seo:write', description: 'Titles, descriptions, canonicals, indexing flags, and redirects.' },
  { id: 'navigation', label: 'Navigation', group: 'Content', requiredPermission: 'navigation:write', description: 'Header and footer links synced with public navigation.' },
  { id: 'newsletter', label: 'Newsletter', group: 'Growth', requiredPermission: 'newsletter:manage', description: 'Consent-backed subscriber list and export readiness.' },
  { id: 'analytics', label: 'Analytics', group: 'Growth', requiredPermission: 'analytics:read', description: 'Traffic, landing pages, CTA interactions, and conversion trends.', phaseNote: 'GA4 reporting integration arrives in Phase 6.' },
  { id: 'tracking', label: 'Marketing & Tracking', group: 'Growth', requiredPermission: 'tracking:write', description: 'Consent-gated GTM, GA4, Google Ads, and Meta Pixel settings.', phaseNote: 'Event tags wired in Phase 6.' },
  { id: 'tools', label: 'Marketing Tools', group: 'Growth', requiredPermission: 'tools:write', description: 'Visibility and configuration for UTM, ROAS, CPC, and planning tools.', phaseNote: 'Interactive calculators arrive in Phase 7.' },
  { id: 'team', label: 'Team Management', group: 'Administration', requiredPermission: 'team:manage', description: 'Invitations, role assignments, account status, and session revocation.' },
  { id: 'integrations', label: 'Integrations', group: 'Administration', requiredPermission: 'integrations:write', description: 'Binding status for D1, R2, Turnstile, and transactional email.' },
  { id: 'security', label: 'Security Center', group: 'Administration', requiredPermission: 'security:manage', description: 'Active sessions, audit logs, 2FA configuration, and security checks.' },
  { id: 'settings', label: 'Website Settings', group: 'Administration', requiredPermission: 'settings:write', description: 'Brand configuration, theme preset, and global non-secret options.' },
  { id: 'academy', label: 'Future Academy', group: 'Reserved', requiredPermission: 'overview:read', description: 'Reserved architecture slot for academy.ashishmishra.com (LMS not yet built).', phaseNote: 'Future development.' },
] as const;

export function hasPermission(
  granted: readonly string[],
  required: PermissionKey,
): boolean {
  return granted.includes(required);
}

export function getAccessibleModules(
  granted: readonly string[],
): AdminModuleDefinition[] {
  return ADMIN_MODULES.filter((mod) => hasPermission(granted, mod.requiredPermission));
}
