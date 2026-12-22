import type { LinkAction, SectionConfig } from '../types/sections';

/**
 * Separated public content module.
 *
 * STRICT VERIFICATION RULE:
 * Only verified facts from the Master Prompt appear as factual statements:
 *   - Ashish Mishra
 *   - Digital Marketing / Performance Marketing Trainer, Advanced Tracking Practitioner, Consultant
 *   - 4+ years of professional experience at NDMIT
 *   - 5,000+ learners trained online and offline
 *   - 16 listed areas of expertise
 *
 * Never invent clients, testimonials, revenue, results, certifications, or case studies.
 * All unverified items are explicitly marked as editable placeholders.
 */

export interface HeroContent {
  readonly kicker: string;
  readonly headline: string;
  readonly subheadline: string;
  readonly primaryCta: LinkAction;
  readonly secondaryCta: LinkAction;
  readonly visualNote: string;
}

export interface VerifiedMetric {
  readonly value: string;
  readonly label: string;
  readonly detail: string;
}

export interface AboutContent {
  readonly kicker: string;
  readonly headline: string;
  readonly paragraphs: readonly string[];
  readonly highlights: readonly string[];
  readonly cta: LinkAction;
}

export interface ExpertiseGroup {
  readonly index: string;
  readonly title: string;
  readonly description: string;
  readonly items: readonly string[];
}

export interface ExpertiseContent {
  readonly kicker: string;
  readonly headline: string;
  readonly intro: string;
  readonly groups: readonly ExpertiseGroup[];
}

export interface ServiceItem {
  readonly slug: string;
  readonly index: string;
  readonly title: string;
  readonly summary: string;
  readonly deliverables: readonly string[];
  readonly href: string;
  readonly featured?: boolean;
}

export interface ServicesContent {
  readonly kicker: string;
  readonly headline: string;
  readonly intro: string;
  readonly items: readonly ServiceItem[];
}

export interface TrainingProgram {
  readonly title: string;
  readonly audience: string;
  readonly summary: string;
  readonly formatNote: string;
  readonly href: string;
}

export interface TrainingContent {
  readonly kicker: string;
  readonly headline: string;
  readonly intro: string;
  readonly programs: readonly TrainingProgram[];
}

export interface TrackingLayer {
  readonly step: string;
  readonly title: string;
  readonly summary: string;
}

export interface TrackingContent {
  readonly kicker: string;
  readonly headline: string;
  readonly intro: string;
  readonly layers: readonly TrackingLayer[];
  readonly cta: LinkAction;
}

export interface CaseStudyPlaceholder {
  readonly title: string;
  readonly category: string;
  readonly statusNote: string;
  readonly contextPlaceholder: string;
  readonly outcomePlaceholder: string;
}

export interface CaseStudiesContent {
  readonly kicker: string;
  readonly headline: string;
  readonly intro: string;
  readonly notice: string;
  readonly items: readonly CaseStudyPlaceholder[];
  readonly cta: LinkAction;
}

export interface TestimonialPlaceholder {
  readonly slotLabel: string;
  readonly quotePlaceholder: string;
  readonly attributionPlaceholder: string;
}

export interface TestimonialsContent {
  readonly kicker: string;
  readonly headline: string;
  readonly intro: string;
  readonly notice: string;
  readonly items: readonly TestimonialPlaceholder[];
}

export interface BlogPreviewItem {
  readonly title: string;
  readonly category: string;
  readonly sourceType: 'MDX via Git' | 'Admin D1';
  readonly summary: string;
}

export interface BlogPreviewContent {
  readonly kicker: string;
  readonly headline: string;
  readonly intro: string;
  readonly notice: string;
  readonly items: readonly BlogPreviewItem[];
  readonly cta: LinkAction;
}

export interface CtaContent {
  readonly headline: string;
  readonly body: string;
  readonly primaryCta: LinkAction;
  readonly secondaryCta: LinkAction;
}

export const VERIFIED_METRICS: readonly VerifiedMetric[] = [
  {
    value: '4+ Years',
    label: 'Professional Experience',
    detail: 'Digital marketing training & execution at NDMIT',
  },
  {
    value: '5,000+',
    label: 'Learners Trained',
    detail: 'Online and offline practical cohorts',
  },
  {
    value: '16',
    label: 'Core Skill Areas',
    detail: 'Paid media, SEO, web, analytics & tracking',
  },
  {
    value: '3 Pillars',
    label: 'Practice Focus',
    detail: 'Training, consulting & advanced measurement',
  },
] as const;

export const HERO_SECTION: SectionConfig<HeroContent> = {
  id: 'hero',
  label: 'Hero',
  order: 10,
  visible: true,
  variant: 'split',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Digital Marketing Trainer · Consultant · Advanced Tracking Practitioner',
    headline: 'Practical performance marketing backed by clean measurement.',
    subheadline:
      'I am Ashish Mishra. With 4+ years at NDMIT and 5,000+ learners trained online and offline, I help businesses run accountable paid campaigns, build dependable tracking setups, and train teams on real execution.',
    primaryCta: { label: 'Book Consultation', href: '/contact/' },
    secondaryCta: { label: 'Explore Services', href: '/services/' },
    visualNote:
      'Portrait slot — replace with a verified high-resolution photograph in Phase 5 Media Library.',
  },
};

export const ABOUT_SECTION: SectionConfig<AboutContent> = {
  id: 'about',
  label: 'About',
  order: 20,
  visible: true,
  variant: 'editorial',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'About Ashish Mishra',
    headline: 'Built in the classroom and tested in live ad accounts.',
    paragraphs: [
      'My work connects three disciplines that belong together: performance marketing execution, hands-on digital marketing training, and accurate conversion measurement.',
      'Over 4+ years at NDMIT, I have trained 5,000+ learners online and offline—translating Google Ads, Meta Ads, SEO, content, email marketing, and tracking workflows into step-by-step practice rather than surface-level theory.',
      'When consulting for businesses, the focus is straightforward: fix data gaps before scaling spend, align reporting with actual lead or revenue outcomes, and leave teams with documentation they can maintain.',
    ],
    highlights: [
      '4+ years of professional experience at NDMIT',
      '5,000+ learners trained online and offline',
      'Covers full-funnel digital marketing alongside advanced tracking',
      'Direct, practical consulting without agency filler',
    ],
    cta: { label: 'Read Full Background', href: '/about/' },
  },
};

export const EXPERTISE_SECTION: SectionConfig<ExpertiseContent> = {
  id: 'expertise',
  label: 'Areas of Expertise',
  order: 30,
  visible: true,
  variant: 'default',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Areas of Expertise',
    headline: 'Full-funnel digital marketing and measurement depth.',
    intro:
      'Balanced expertise across acquisition, organic growth, web foundations, and server-side conversion tracking.',
    groups: [
      {
        index: '01.',
        title: 'Performance Marketing & Acquisition',
        description:
          'Account structure, bidding, creative testing, and budget pacing built around qualified business outcomes.',
        items: [
          'Google Ads',
          'Meta Ads',
          'Google Ads Conversion Tracking',
          'Meta Pixel and Conversions API',
        ],
      },
      {
        index: '02.',
        title: 'Organic, Content & Web Foundations',
        description:
          'Channels that compound long-term demand and give paid campaigns credible landing experiences.',
        items: [
          'SEO',
          'Social Media Marketing',
          'Content Marketing',
          'Email Marketing',
          'Website Creation',
          'Google Search Console',
        ],
      },
      {
        index: '03.',
        title: 'Analytics & Advanced Tracking',
        description:
          'Accurate event architecture, deduplication, and reporting for ecommerce stores and lead-generation businesses.',
        items: [
          'GA4',
          'Google Tag Manager',
          'Advanced Ecommerce Tracking',
          'Service-Based Lead Tracking',
          'Server-Side Tracking',
          'Measurement and Reporting',
        ],
      },
    ],
  },
};

export const SERVICES_SECTION: SectionConfig<ServicesContent> = {
  id: 'services',
  label: 'Services',
  order: 40,
  visible: true,
  variant: 'default',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Services & Consulting',
    headline: 'Focused engagements for acquisition, tracking, and strategy.',
    intro:
      'Work directly with Ashish on campaign setup, measurement audits, or ongoing strategic consulting.',
    items: [
      {
        slug: 'google-ads',
        index: '01.',
        title: 'Google Ads Management & Audits',
        summary:
          'Search, Performance Max, and conversion-focused campaign structures paired with verified conversion tracking so budgets optimize on real enquiries and purchases.',
        deliverables: [
          'Account and search-term audit',
          'Campaign and landing-page alignment',
          'Conversion action cleanup and bidding review',
        ],
        href: '/services/google-ads/',
        featured: true,
      },
      {
        slug: 'meta-ads',
        index: '02.',
        title: 'Meta Ads Strategy & Execution',
        summary:
          'Lead-generation and ecommerce funnels on Meta with structured creative testing, Pixel verification, and Conversions API readiness.',
        deliverables: [
          'Funnel and audience structure',
          'Creative testing cadence',
          'Pixel and CAPI signal quality review',
        ],
        href: '/services/meta-ads/',
      },
      {
        slug: 'advanced-tracking',
        index: '03.',
        title: 'Advanced Tracking & Measurement',
        summary:
          'End-to-end GA4, Google Tag Manager, ecommerce data layer, lead tracking, and server-side implementation with clean event deduplication.',
        deliverables: [
          'GA4 & GTM container setup or audit',
          'Ecommerce and service-based lead tracking',
          'Google Ads conversions, Meta CAPI & reporting',
        ],
        href: '/services/advanced-tracking/',
        featured: true,
      },
      {
        slug: 'consulting',
        index: '04.',
        title: 'Digital Marketing Consulting',
        summary:
          'Advisory sessions for founders, institutes, and marketing teams needing clarity across channel mix, reporting, websites, and in-house workflows.',
        deliverables: [
          'Channel priority and budget roadmap',
          'Reporting and attribution review',
          'Team Q&A and execution documentation',
        ],
        href: '/services/consulting/',
      },
    ],
  },
};

export const TRAINING_SECTION: SectionConfig<TrainingContent> = {
  id: 'training',
  label: 'Training',
  order: 50,
  visible: true,
  variant: 'default',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Digital Marketing Training',
    headline: 'Hands-on training shaped by 5,000+ learners.',
    intro:
      'Grounded in 4+ years of classroom and online instruction at NDMIT, programs emphasize real dashboards, structured assignments, and practical troubleshooting.',
    programs: [
      {
        title: 'Core & Specialized Courses',
        audience: 'Students, career switchers & practitioners',
        summary:
          'Structured modules covering Google Ads, Meta Ads, SEO, social media, content, email marketing, website creation, GA4, and GTM.',
        formatNote: 'Placeholder — add upcoming cohort schedule & syllabus links once approved.',
        href: '/training/courses/',
      },
      {
        title: 'Corporate & Team Training',
        audience: 'In-house marketing teams & businesses',
        summary:
          'Custom workshops tailored to your ad accounts, tracking stack, reporting cadence, and internal execution gaps.',
        formatNote: 'Custom online or offline workshop format — enquire for agenda.',
        href: '/training/corporate/',
      },
    ],
  },
};

export const TRACKING_SECTION: SectionConfig<TrackingContent> = {
  id: 'tracking',
  label: 'Tracking & Measurement',
  order: 60,
  visible: true,
  variant: 'split',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Measurement Approach',
    headline: 'Why campaigns perform better when data is structured first.',
    intro:
      'Accurate measurement is the backbone of performance marketing—not a separate afterthought. Every implementation follows four sequential layers.',
    layers: [
      {
        step: '01',
        title: 'Event & Funnel Definition',
        summary: 'Map the actions that represent real intent for ecommerce or service-based lead flows.',
      },
      {
        step: '02',
        title: 'Consent-Aware Data Capture',
        summary: 'Implement clean GTM triggers, data layer parameters, and UTM attribution without exposing personal data.',
      },
      {
        step: '03',
        title: 'Platform Signal Alignment',
        summary: 'Send deduplicated conversion signals to GA4, Google Ads, and Meta Pixel / Conversions API.',
      },
      {
        step: '04',
        title: 'Decision-Ready Reporting',
        summary: 'Build clear reports tied to lead quality, campaign efficiency, and actionable next steps.',
      },
    ],
    cta: { label: 'View Tracking Services', href: '/services/advanced-tracking/' },
  },
};

export const CASE_STUDIES_SECTION: SectionConfig<CaseStudiesContent> = {
  id: 'case-studies',
  label: 'Case Studies',
  order: 70,
  visible: true,
  variant: 'default',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Case Studies',
    headline: 'Documented work — awaiting verified entries.',
    intro:
      'No fabricated results or client names are published here. Replace these structured slots with verified, client-approved case studies when ready.',
    notice:
      'Editable placeholder section — populate via Phase 5 CMS once client permissions and verified metrics are finalized.',
    items: [
      {
        title: '[Placeholder] Performance Marketing Engagement',
        category: 'Google Ads & Meta Ads',
        statusNote: 'Awaiting verified brief',
        contextPlaceholder:
          'Add client industry (anonymized if needed), starting challenge, budget scope, and campaign timeframe.',
        outcomePlaceholder: 'Add verified metric with explicit units and timeframe.',
      },
      {
        title: '[Placeholder] Advanced Ecommerce Tracking Setup',
        category: 'GA4 · GTM · CAPI',
        statusNote: 'Awaiting verified brief',
        contextPlaceholder:
          'Document store platform, missing purchase/event gaps, and deduplication approach used.',
        outcomePlaceholder: 'Add verified event match or reporting accuracy improvement.',
      },
      {
        title: '[Placeholder] Service-Based Lead Tracking & Attribution',
        category: 'Lead Tracking · Reporting',
        statusNote: 'Awaiting verified brief',
        contextPlaceholder:
          'Describe enquiry funnel, CRM/form handoff, and Google Ads conversion import setup.',
        outcomePlaceholder: 'Add verified lead quality or tracking reliability result.',
      },
    ],
    cta: { label: 'View Case Studies Structure', href: '/case-studies/' },
  },
};

export const TESTIMONIALS_SECTION: SectionConfig<TestimonialsContent> = {
  id: 'testimonials',
  label: 'Testimonials',
  order: 80,
  visible: true,
  variant: 'default',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Testimonials',
    headline: 'Feedback from learners and clients.',
    intro:
      'Every testimonial slot below is reserved strictly for verified, attributable quotes with full permission to publish.',
    notice:
      'Editable placeholder section — no synthetic reviews or placeholder names are used.',
    items: [
      {
        slotLabel: 'Learner Testimonial Slot 01',
        quotePlaceholder:
          'Replace with a verified quote describing the practical skills gained and how they were applied.',
        attributionPlaceholder: 'Verified full name · Role / Cohort · Organization (optional)',
      },
      {
        slotLabel: 'Consulting Client Slot 02',
        quotePlaceholder:
          'Replace with a verified quote detailing the tracking or campaign problem solved and outcome.',
        attributionPlaceholder: 'Verified full name · Role · Organization',
      },
      {
        slotLabel: 'Corporate Training Slot 03',
        quotePlaceholder:
          'Replace with a verified quote from a team lead covering workshop clarity and applicability.',
        attributionPlaceholder: 'Verified full name · Role · Company',
      },
    ],
  },
};

export const BLOG_PREVIEWS_SECTION: SectionConfig<BlogPreviewContent> = {
  id: 'blog-previews',
  label: 'Blog Previews',
  order: 90,
  visible: true,
  variant: 'default',
  designLocked: false,
  contentLocked: false,
  content: {
    kicker: 'Articles & Technical Tutorials',
    headline: 'Hybrid publishing built for depth and speed.',
    intro:
      'In-depth tracking tutorials will live as Git-managed MDX posts; timely updates and guides will be managed from the Phase 5 admin dashboard.',
    notice:
      'Planned editorial slots below — publishing engine arrives in Phase 5.',
    items: [
      {
        title: '[Planned] GA4 & GTM Lead-Tracking Blueprint for Service Websites',
        category: 'Advanced Tracking',
        sourceType: 'MDX via Git',
        summary: 'Planned technical tutorial covering data layer naming, form success gating, and duplicate prevention.',
      },
      {
        title: '[Planned] Structuring Google Ads Conversion Actions Without Double Counting',
        category: 'Google Ads',
        sourceType: 'MDX via Git',
        summary: 'Planned walkthrough on primary vs. secondary conversion actions, enhanced conversions, and bidding alignment.',
      },
      {
        title: '[Planned] Practical Measurement Checklist Before Scaling Meta Ads',
        category: 'Meta Ads',
        sourceType: 'Admin D1',
        summary: 'Planned pre-launch checklist covering Pixel events, Conversions API deduplication, and UTM discipline.',
      },
    ],
    cta: { label: 'Browse Blog Landing', href: '/blog/' },
  },
};

export const CTA_SECTION: SectionConfig<CtaContent> = {
  id: 'cta',
  label: 'Primary Call to Action',
  order: 100,
  visible: true,
  variant: 'default',
  designLocked: false,
  contentLocked: false,
  content: {
    headline: 'Need clear tracking, accountable campaigns, or practical training?',
    body: 'Share your current goals, ad channels, or team training needs. Responses and form storage will connect to Cloudflare D1 in Phase 3 and Phase 5.',
    primaryCta: { label: 'Book Consultation', href: '/contact/' },
    secondaryCta: { label: 'Explore Training', href: '/training/' },
  },
};

export const HOMEPAGE_SECTIONS = [
  HERO_SECTION,
  ABOUT_SECTION,
  EXPERTISE_SECTION,
  SERVICES_SECTION,
  TRAINING_SECTION,
  TRACKING_SECTION,
  CASE_STUDIES_SECTION,
  TESTIMONIALS_SECTION,
  BLOG_PREVIEWS_SECTION,
  CTA_SECTION,
] as const;

export const LEGAL_PLACEHOLDER_NOTICE =
  'Draft template — review and finalize with legal counsel before launching in production.';
