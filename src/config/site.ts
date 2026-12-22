/**
 * Centralized platform configuration (separated from components and business logic).
 * Update verified brand details here without editing page templates.
 */

export interface PlatformPhase {
  readonly number: number;
  readonly label: string;
  readonly status: 'complete' | 'in-progress' | 'planned';
}

export const SITE_CONFIG = {
  brandName: 'Ashish Mishra',
  platformTitle: 'Ashish Mishra Personal Brand Platform',
  defaultDescription:
    'Digital marketing and performance marketing trainer, advanced tracking practitioner, and consultant — built on a modular Astro and Cloudflare Workers foundation.',
  defaultLocale: 'en',
  siteUrl: 'https://ashishmishra.com',
  academySubdomain: 'academy.ashishmishra.com',
  positioning: [
    'Digital Marketing / Performance Marketing Trainer',
    'Advanced Tracking Practitioner',
    'Digital Marketing Consultant',
  ],
  verifiedHighlights: [
    '4+ years of professional experience at NDMIT',
    '5,000+ learners trained online and offline',
  ],
  designStatus: 'provisional' as const,
  architecture: {
    framework: 'Astro',
    uiIslands: 'React',
    styling: 'Tailwind CSS',
    runtime: 'Cloudflare Workers (Free Plan — 10 ms CPU budget)',
    renderingStrategy: 'Static prerender by default; SSR opt-in per route',
    deploymentWorkflow: 'VS Code -> Git -> Cloudflare Workers Builds',
    buildCommand: 'npm run build',
    deployCommand: 'npx wrangler deploy',
  },
} as const;

export const PLATFORM_PHASES: readonly PlatformPhase[] = [
  { number: 1, label: 'Project Foundation & Technical Setup', status: 'complete' },
  { number: 2, label: 'Public Website & Component-Based Design', status: 'complete' },
  { number: 3, label: 'Backend & Database (D1 / R2)', status: 'complete' },
  { number: 4, label: 'Centralized Admin Dashboard & Security', status: 'complete' },
  { number: 5, label: 'Forms, Leads, Thank You Pages & CMS', status: 'complete' },
  { number: 6, label: 'Analytics & Advanced Tracking', status: 'complete' },
  { number: 7, label: 'Marketing Tools & Automation', status: 'complete' },
  { number: 8, label: 'Final QA & Production Deployment Prep', status: 'complete' },
] as const;

export const PLANNED_DIRECTORY_MAP = [
  { path: 'src/components/public', purpose: 'Public site UI components (Phase 2)' },
  { path: 'src/components/admin', purpose: 'Admin dashboard components (Phase 4)' },
  { path: 'src/components/shared', purpose: 'Shared primitives & islands (Phase 2+)' },
  { path: 'src/layouts', purpose: 'Base, public, and admin page layouts' },
  { path: 'src/pages', purpose: 'Prerendered routes & opt-in SSR API routes' },
  { path: 'src/features', purpose: 'Domain modules (forms, leads, blog, tools)' },
  { path: 'src/config', purpose: 'Typed site, route, and feature configuration' },
  { path: 'src/content', purpose: 'Git-managed MDX technical tutorials (Phase 5)' },
  { path: 'src/styles', purpose: 'Provisional design tokens & global CSS' },
  { path: 'src/db/migrations', purpose: 'Version-controlled D1 SQL migrations (Phase 3)' },
  { path: 'src/integrations', purpose: 'Turnstile, email, analytics & R2 adapters' },
  { path: 'src/security', purpose: 'Auth, RBAC, CSRF, and validation utilities' },
  { path: 'tests', purpose: 'Automated unit and integration tests (Vitest)' },
  { path: 'docs', purpose: 'Architecture and Cloudflare deployment guides' },
] as const;
