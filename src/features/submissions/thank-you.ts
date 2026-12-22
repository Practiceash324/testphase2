import type { D1DatabaseLike } from '../../db/types';
import { sha256Hex } from '../../security/crypto';

export interface ThankYouPageContent {
  readonly slug: 'contact' | 'consultation' | 'training' | 'newsletter';
  readonly eventName: string;
  readonly kicker: string;
  readonly title: string;
  readonly description: string;
  readonly nextSteps: readonly string[];
  readonly primaryCta: { readonly label: string; readonly href: string };
  readonly secondaryCta: { readonly label: string; readonly href: string };
  readonly relatedResources: readonly { readonly label: string; readonly href: string; readonly summary: string }[];
}

export const THANK_YOU_PAGES: Record<ThankYouPageContent['slug'], ThankYouPageContent> = {
  contact: {
    slug: 'contact',
    eventName: 'form_submit',
    kicker: 'Enquiry Received',
    title: 'Thank you for reaching out.',
    description: 'Your message has been logged safely. Expect a direct reply after reviewing your goals and context.',
    nextSteps: [
      'Your enquiry is recorded in the lead system without exposing personal details in URLs.',
      'Initial review focuses on scope, current tracking/marketing setup, and timelines.',
      'Follow-up will arrive via the email address you provided.',
    ],
    primaryCta: { label: 'Explore Marketing Tools', href: '/tools/' },
    secondaryCta: { label: 'Back to Home', href: '/' },
    relatedResources: [
      { label: 'Services Overview', href: '/services/', summary: 'Google Ads, Meta Ads, tracking, and consulting scope.' },
      { label: 'Insights & Tutorials', href: '/blog/', summary: 'Practical measurement and performance marketing articles.' },
    ],
  },
  consultation: {
    slug: 'consultation',
    eventName: 'consultation_request',
    kicker: 'Consultation Request',
    title: 'Your consultation request is in.',
    description: 'Thank you for sharing your performance marketing or tracking priorities. You will receive scheduling details after review.',
    nextSteps: [
      'Account objectives and measurement gaps will be reviewed before the call.',
      'Bring any current campaign goals or tracking questions you want to prioritize.',
      'A response with proposed next steps will follow by email.',
    ],
    primaryCta: { label: 'Review Advanced Tracking', href: '/services/advanced-tracking/' },
    secondaryCta: { label: 'Open ROAS Calculator', href: '/tools/' },
    relatedResources: [
      { label: 'Performance Consulting', href: '/services/consulting/', summary: 'How advisory engagements are structured.' },
      { label: 'Resources Library', href: '/resources/', summary: 'Checklists, frameworks, and planning tools.' },
    ],
  },
  training: {
    slug: 'training',
    eventName: 'training_enquiry',
    kicker: 'Training Enquiry',
    title: 'Thanks for your training enquiry.',
    description: 'Whether you are exploring individual learning or corporate team workshops, your request has been recorded.',
    nextSteps: [
      'Audience level, format (online or offline), and focus topics will be matched.',
      'Relevant curriculum outlines and upcoming schedules will be shared by email.',
      'Feel free to explore the free calculators while you wait.',
    ],
    primaryCta: { label: 'Explore Training Programs', href: '/training/' },
    secondaryCta: { label: 'Try Free Tools', href: '/tools/' },
    relatedResources: [
      { label: 'Courses Overview', href: '/training/courses/', summary: 'Practical modules across ads and analytics.' },
      { label: 'Corporate Training', href: '/training/corporate/', summary: 'Custom workshops for marketing teams.' },
    ],
  },
  newsletter: {
    slug: 'newsletter',
    eventName: 'newsletter_subscribe',
    kicker: 'Subscription Confirmed',
    title: 'You are subscribed to updates.',
    description: 'Thank you for subscribing. You will only receive practical digital marketing, tracking, and analytics notes — unsubscribe anytime.',
    nextSteps: [
      'Your consent preference and signup source are stored securely.',
      'Bookmark the Tools page for fast access to UTM, ROAS, CPC, and planning utilities.',
      'Check the Blog & Tutorials section for the latest walkthroughs.',
    ],
    primaryCta: { label: 'Browse Blog & Tutorials', href: '/blog/' },
    secondaryCta: { label: 'Open Marketing Tools', href: '/tools/' },
    relatedResources: [
      { label: 'UTM Builder & Calculators', href: '/tools/', summary: 'Free zero-login campaign planning utilities.' },
      { label: 'Expertise Areas', href: '/expertise/', summary: 'Explore all 16 core areas of focus.' },
    ],
  },
};

export function parseConversionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key === 'am_conv_once' && val) {
      return decodeURIComponent(val);
    }
  }
  return null;
}

/**
 * Atomically consume the one-time conversion token so direct visits and page refreshes
 * NEVER fire duplicate conversion events.
 */
export async function consumeOneTimeConversionToken(
  db: D1DatabaseLike,
  rawToken: string | null,
): Promise<{ valid: boolean; submissionId: string | null }> {
  if (!rawToken || rawToken.length < 16) {
    return { valid: false, submissionId: null };
  }

  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();

  const row = await db
    .prepare(
      `SELECT id FROM form_submissions
       WHERE conversion_token_hash = ? AND conversion_fired_at IS NULL
       LIMIT 1`,
    )
    .bind(tokenHash)
    .first<{ id: string }>();

  if (!row) {
    return { valid: false, submissionId: null };
  }

  const res = await db
    .prepare(
      `UPDATE form_submissions
       SET conversion_fired_at = ?
       WHERE id = ? AND conversion_fired_at IS NULL`,
    )
    .bind(nowIso, row.id)
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    return { valid: false, submissionId: null };
  }

  return { valid: true, submissionId: row.id };
}
