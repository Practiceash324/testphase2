import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DESIGN_OPTIONS, DEFAULT_THEME_PRESET } from '../src/data/design-options';
import {
  ALL_PUBLIC_ROUTES,
  FOOTER_COLUMNS,
  HEADER_NAV_LINKS,
  HEADER_PRIMARY_CTA,
} from '../src/data/site-navigation';
import { EXPERTISE_SECTION, HOMEPAGE_SECTIONS } from '../src/data/public-content';
import { sortVisibleSections, type SectionControlMeta } from '../src/types/sections';

const root = process.cwd();

function routeToFile(route: string): string {
  if (route === '/') return path.join(root, 'src/pages/index.astro');
  const trimmed = route.replace(/^\/|\/$/g, '');
  return path.join(root, 'src/pages', trimmed, 'index.astro');
}

describe('Phase 2 public website architecture', () => {
  it('implements all 20 planned public routes plus the /preview/ component lab', () => {
    expect(ALL_PUBLIC_ROUTES).toHaveLength(20);
    for (const route of ALL_PUBLIC_ROUTES) {
      expect(existsSync(routeToFile(route)), `Missing route file for ${route}`).toBe(true);
    }
    expect(existsSync(routeToFile('/preview/'))).toBe(true);
  });

  it('provides all reusable homepage and contact components', () => {
    const requiredComponents = [
      'src/components/public/Header.astro',
      'src/components/public/Footer.astro',
      'src/components/public/Hero.astro',
      'src/components/public/About.astro',
      'src/components/public/Expertise.astro',
      'src/components/public/Services.astro',
      'src/components/public/Training.astro',
      'src/components/public/TrackingMeasurement.astro',
      'src/components/public/CaseStudies.astro',
      'src/components/public/Testimonials.astro',
      'src/components/public/BlogPreviews.astro',
      'src/components/public/CTA.astro',
      'src/components/public/ContactForm.astro',
      'src/components/shared/DesignPreviewControls.tsx',
    ];
    for (const file of requiredComponents) {
      expect(existsSync(path.join(root, file)), `Missing ${file}`).toBe(true);
    }
  });

  it('includes all 16 verified expertise areas from the Master Prompt', () => {
    const allItems = EXPERTISE_SECTION.content.groups.flatMap((g) => g.items);
    expect(allItems).toHaveLength(16);
    expect(allItems).toContain('Google Ads');
    expect(allItems).toContain('Meta Ads');
    expect(allItems).toContain('SEO');
    expect(allItems).toContain('GA4');
    expect(allItems).toContain('Google Tag Manager');
    expect(allItems).toContain('Server-Side Tracking');
    expect(allItems).toContain('Meta Pixel and Conversions API');
  });

  it('filters hidden sections and orders visible sections accurately', () => {
    const sample: SectionControlMeta[] = [
      { id: 'c', label: 'C', order: 30, visible: true, variant: 'default', designLocked: false, contentLocked: false },
      { id: 'b', label: 'B', order: 20, visible: false, variant: 'default', designLocked: true, contentLocked: false },
      { id: 'a', label: 'A', order: 10, visible: true, variant: 'split', designLocked: false, contentLocked: true },
    ];
    const sorted = sortVisibleSections(sample);
    expect(sorted.map((s) => s.id)).toEqual(['a', 'c']);
    expect(sortVisibleSections(HOMEPAGE_SECTIONS)).toHaveLength(10);
  });

  it('defines 3 distinct provisional theme options wired into tokens.css', () => {
    expect(DESIGN_OPTIONS).toHaveLength(3);
    expect(DESIGN_OPTIONS.some((o) => o.id === DEFAULT_THEME_PRESET)).toBe(true);
    const tokensCss = readFileSync(path.join(root, 'src/styles/tokens.css'), 'utf-8');
    for (const opt of DESIGN_OPTIONS) {
      expect(tokensCss).toContain(`[data-theme-preset='${opt.id}']`);
    }
  });

  it('keeps the top bar clean (5 nav links + 1 primary CTA) and links legal pages in footer', () => {
    expect(HEADER_NAV_LINKS.length).toBeLessThanOrEqual(5);
    expect(HEADER_PRIMARY_CTA.href).toBe('/contact/');
    const footerHrefs = FOOTER_COLUMNS.flatMap((c) => c.links.map((l) => l.href));
    expect(footerHrefs).toContain('/privacy-policy/');
    expect(footerHrefs).toContain('/terms/');
    expect(footerHrefs).toContain('/disclaimer/');
    expect(footerHrefs).toContain('/preview/');
  });
});
