/**
 * Unified Phase 6 analytics event schema, attribution parser, and consent helpers.
 * Strictly strips any PII keys before events ever reach advertising or analytics tags.
 */

export type TrackingEventName =
  | 'page_view'
  | 'cta_click'
  | 'contact_interaction'
  | 'consultation_request'
  | 'training_enquiry'
  | 'form_submit'
  | 'newsletter_subscribe'
  | 'tool_interaction';

export const ALLOWED_TRACKING_EVENTS: readonly TrackingEventName[] = [
  'page_view',
  'cta_click',
  'contact_interaction',
  'consultation_request',
  'training_enquiry',
  'form_submit',
  'newsletter_subscribe',
  'tool_interaction',
] as const;

export interface ConsentState {
  readonly analytics: boolean;
  readonly marketing: boolean;
  readonly decidedAt: string;
}

export interface AttributionSnapshot {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  landing_page: string;
  referrer: string;
}

const PII_KEY_PATTERN = /email|phone|mobile|name|message|address|password|token|secret/i;

export function sanitizeEventParams(
  params: Record<string, unknown> | undefined,
): Record<string, string | number | boolean> {
  if (!params) return {};
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (PII_KEY_PATTERN.test(key)) continue;
    if (typeof value === 'string') {
      clean[key] = value.slice(0, 120);
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key] = value;
    } else if (typeof value === 'boolean') {
      clean[key] = value;
    }
  }
  return clean;
}

export function extractAttributionFromUrl(
  href: string,
  referrer = '',
): AttributionSnapshot {
  const empty: AttributionSnapshot = {
    utm_source: '',
    utm_medium: '',
    utm_campaign: '',
    utm_content: '',
    utm_term: '',
    landing_page: '',
    referrer: referrer.slice(0, 240),
  };

  try {
    const parsed = new URL(href);
    return {
      utm_source: (parsed.searchParams.get('utm_source') ?? '').trim().slice(0, 100),
      utm_medium: (parsed.searchParams.get('utm_medium') ?? '').trim().slice(0, 100),
      utm_campaign: (parsed.searchParams.get('utm_campaign') ?? '').trim().slice(0, 120),
      utm_content: (parsed.searchParams.get('utm_content') ?? '').trim().slice(0, 120),
      utm_term: (parsed.searchParams.get('utm_term') ?? '').trim().slice(0, 120),
      landing_page: `${parsed.pathname}${parsed.search}`.slice(0, 240),
      referrer: referrer.slice(0, 240),
    };
  } catch {
    return empty;
  }
}

export function canDispatchCategory(
  consent: ConsentState | null,
  category: 'analytics' | 'marketing',
): boolean {
  if (!consent) return false;
  return category === 'analytics' ? consent.analytics === true : consent.marketing === true;
}
