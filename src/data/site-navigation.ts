import type { LinkAction } from '../types/sections';

/**
 * Navigation follows the 3-zone Top Bar Contract:
 * [Brand wordmark] — [5 single-line nav links] — [1 primary CTA]
 */
export const HEADER_NAV_LINKS: readonly LinkAction[] = [
  { label: 'About', href: '/about/' },
  { label: 'Services', href: '/services/' },
  { label: 'Training', href: '/training/' },
  { label: 'Insights', href: '/blog/' },
  { label: 'Tools', href: '/tools/' },
] as const;

export const HEADER_PRIMARY_CTA: LinkAction = {
  label: 'Book Consultation',
  href: '/contact/',
};

export interface FooterColumn {
  readonly heading: string;
  readonly links: readonly LinkAction[];
}

export const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: 'Practice',
    links: [
      { label: 'About', href: '/about/' },
      { label: 'Experience', href: '/experience/' },
      { label: 'Expertise', href: '/expertise/' },
      { label: 'Case Studies', href: '/case-studies/' },
      { label: 'Contact', href: '/contact/' },
    ],
  },
  {
    heading: 'Services',
    links: [
      { label: 'All Services', href: '/services/' },
      { label: 'Google Ads', href: '/services/google-ads/' },
      { label: 'Meta Ads', href: '/services/meta-ads/' },
      { label: 'Advanced Tracking', href: '/services/advanced-tracking/' },
      { label: 'Consulting', href: '/services/consulting/' },
    ],
  },
  {
    heading: 'Training & Library',
    links: [
      { label: 'Training Overview', href: '/training/' },
      { label: 'Courses', href: '/training/courses/' },
      { label: 'Corporate Training', href: '/training/corporate/' },
      { label: 'Blog & Tutorials', href: '/blog/' },
      { label: 'Resources & Tools', href: '/resources/' },
    ],
  },
  {
    heading: 'Legal & Review',
    links: [
      { label: 'Privacy Policy', href: '/privacy-policy/' },
      { label: 'Terms of Use', href: '/terms/' },
      { label: 'Disclaimer', href: '/disclaimer/' },
      { label: 'Design Preview Lab', href: '/preview/' },
    ],
  },
] as const;

export const ALL_PUBLIC_ROUTES: readonly string[] = [
  '/',
  '/about/',
  '/experience/',
  '/expertise/',
  '/services/',
  '/services/google-ads/',
  '/services/meta-ads/',
  '/services/advanced-tracking/',
  '/services/consulting/',
  '/training/',
  '/training/courses/',
  '/training/corporate/',
  '/case-studies/',
  '/blog/',
  '/tools/',
  '/resources/',
  '/contact/',
  '/privacy-policy/',
  '/terms/',
  '/disclaimer/',
] as const;
