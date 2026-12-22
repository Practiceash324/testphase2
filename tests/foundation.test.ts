import { describe, expect, it } from 'vitest';
import { site } from '../src/content/site';
import { withSecurityHeaders } from '../src/security/headers';

describe('foundation', () => {
  it('adds security headers and keeps status', () => {
    const res = withSecurityHeaders(new Response('x', { status: 201 }));
    expect(res.status).toBe(201);
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
  });
  it('has the brand name', () => expect(site.name).toBe('Ashish Mishra'));
});

import { pages } from '../src/content/pages';
import { homeSections, visibleSections } from '../src/config/sections';
describe('public site', () => {
  it('has unique page paths', () => expect(new Set(pages.map((p) => p.path)).size).toBe(pages.length));
  it('hides and orders sections', () => {
    const [a, b] = homeSections;
    expect(visibleSections([{ ...b, order: 2 }, { ...a, order: 1 }, { ...a, visible: false }]).map((s) => s.id)).toEqual([a.id, b.id]);
  });
});
