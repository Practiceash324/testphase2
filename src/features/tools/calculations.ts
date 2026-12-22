/**
 * Pure, validated calculation engine for Phase 7 Marketing Tools.
 * Zero DOM dependencies so every formula is unit-tested directly.
 */

export interface UtmInput {
  baseUrl: string;
  source: string;
  medium: string;
  campaign: string;
  term?: string;
  content?: string;
  lowercase?: boolean;
}

export interface UtmResult {
  ok: boolean;
  url?: string;
  error?: string;
}

function normalizeUtmValue(value: string, lowercase: boolean): string {
  const cleaned = value.trim().replace(/\s+/g, '-');
  return lowercase ? cleaned.toLowerCase() : cleaned;
}

export function buildUtmUrl(input: UtmInput): UtmResult {
  const rawUrl = input.baseUrl.trim();
  if (!rawUrl) return { ok: false, error: 'Enter a destination website URL.' };

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'Enter a valid URL starting with https:// or http://.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
  }

  const lower = input.lowercase !== false;
  const source = normalizeUtmValue(input.source, lower);
  const medium = normalizeUtmValue(input.medium, lower);
  const campaign = normalizeUtmValue(input.campaign, lower);

  if (!source) return { ok: false, error: 'Campaign source (utm_source) is required.' };
  if (!medium) return { ok: false, error: 'Campaign medium (utm_medium) is required.' };
  if (!campaign) return { ok: false, error: 'Campaign name (utm_campaign) is required.' };

  parsed.searchParams.set('utm_source', source);
  parsed.searchParams.set('utm_medium', medium);
  parsed.searchParams.set('utm_campaign', campaign);

  const term = normalizeUtmValue(input.term ?? '', lower);
  const content = normalizeUtmValue(input.content ?? '', lower);
  if (term) parsed.searchParams.set('utm_term', term);
  else parsed.searchParams.delete('utm_term');
  if (content) parsed.searchParams.set('utm_content', content);
  else parsed.searchParams.delete('utm_content');

  return { ok: true, url: parsed.toString() };
}

export interface RoasInput {
  adSpend: number;
  revenue: number;
  profitMarginPercent?: number;
}

export interface RoasResult {
  ok: boolean;
  error?: string;
  roasMultiple?: number;
  roasPercent?: number;
  netReturn?: number;
  estimatedGrossProfit?: number;
  breakEvenRoas?: number | null;
}

export function calculateRoas(input: RoasInput): RoasResult {
  if (!Number.isFinite(input.adSpend) || input.adSpend <= 0) {
    return { ok: false, error: 'Ad spend must be greater than zero.' };
  }
  if (!Number.isFinite(input.revenue) || input.revenue < 0) {
    return { ok: false, error: 'Revenue must be zero or greater.' };
  }

  const roasMultiple = input.revenue / input.adSpend;
  const roasPercent = roasMultiple * 100;
  const netReturn = input.revenue - input.adSpend;

  let estimatedGrossProfit: number | undefined;
  let breakEvenRoas: number | null = null;
  if (input.profitMarginPercent !== undefined && Number.isFinite(input.profitMarginPercent)) {
    if (input.profitMarginPercent <= 0 || input.profitMarginPercent > 100) {
      return { ok: false, error: 'Profit margin must be between 1% and 100%.' };
    }
    estimatedGrossProfit = input.revenue * (input.profitMarginPercent / 100) - input.adSpend;
    breakEvenRoas = 100 / input.profitMarginPercent;
  }

  return {
    ok: true,
    roasMultiple,
    roasPercent,
    netReturn,
    estimatedGrossProfit,
    breakEvenRoas,
  };
}

export interface CpcInput {
  adSpend: number;
  clicks: number;
  impressions?: number;
  targetBudget?: number;
}

export interface CpcResult {
  ok: boolean;
  error?: string;
  cpc?: number;
  ctrPercent?: number | null;
  cpm?: number | null;
  projectedClicksAtBudget?: number | null;
}

export function calculateCpc(input: CpcInput): CpcResult {
  if (!Number.isFinite(input.adSpend) || input.adSpend < 0) {
    return { ok: false, error: 'Ad spend must be zero or greater.' };
  }
  if (!Number.isFinite(input.clicks) || input.clicks <= 0) {
    return { ok: false, error: 'Clicks must be greater than zero.' };
  }

  const cpc = input.adSpend / input.clicks;
  let ctrPercent: number | null = null;
  let cpm: number | null = null;

  if (input.impressions !== undefined && input.impressions > 0) {
    if (input.clicks > input.impressions) {
      return { ok: false, error: 'Clicks cannot exceed total impressions.' };
    }
    ctrPercent = (input.clicks / input.impressions) * 100;
    cpm = (input.adSpend / input.impressions) * 1000;
  }

  const projectedClicksAtBudget =
    input.targetBudget !== undefined && input.targetBudget > 0 && cpc > 0
      ? Math.floor(input.targetBudget / cpc)
      : null;

  return {
    ok: true,
    cpc,
    ctrPercent,
    cpm,
    projectedClicksAtBudget,
  };
}

export interface CampaignPlanInput {
  monthlyBudget: number;
  expectedCpc: number;
  landingConversionRatePercent: number;
  leadToCustomerRatePercent?: number;
  averageOrderValue?: number;
}

export interface CampaignPlanResult {
  ok: boolean;
  error?: string;
  projectedClicks?: number;
  projectedLeads?: number;
  projectedCpl?: number | null;
  projectedCustomers?: number | null;
  projectedCpa?: number | null;
  projectedRevenue?: number | null;
  projectedRoas?: number | null;
}

export function calculateCampaignPlan(input: CampaignPlanInput): CampaignPlanResult {
  if (!Number.isFinite(input.monthlyBudget) || input.monthlyBudget <= 0) {
    return { ok: false, error: 'Budget must be greater than zero.' };
  }
  if (!Number.isFinite(input.expectedCpc) || input.expectedCpc <= 0) {
    return { ok: false, error: 'Expected CPC must be greater than zero.' };
  }
  if (
    !Number.isFinite(input.landingConversionRatePercent) ||
    input.landingConversionRatePercent <= 0 ||
    input.landingConversionRatePercent > 100
  ) {
    return { ok: false, error: 'Landing page conversion rate must be between 0.1% and 100%.' };
  }

  const projectedClicks = input.monthlyBudget / input.expectedCpc;
  const projectedLeads = projectedClicks * (input.landingConversionRatePercent / 100);
  const projectedCpl = projectedLeads > 0 ? input.monthlyBudget / projectedLeads : null;

  let projectedCustomers: number | null = null;
  let projectedCpa: number | null = null;
  let projectedRevenue: number | null = null;
  let projectedRoas: number | null = null;

  if (
    input.leadToCustomerRatePercent !== undefined &&
    input.leadToCustomerRatePercent > 0 &&
    input.leadToCustomerRatePercent <= 100
  ) {
    projectedCustomers = projectedLeads * (input.leadToCustomerRatePercent / 100);
    projectedCpa = projectedCustomers > 0 ? input.monthlyBudget / projectedCustomers : null;
    if (input.averageOrderValue !== undefined && input.averageOrderValue >= 0) {
      projectedRevenue = projectedCustomers * input.averageOrderValue;
      projectedRoas = projectedRevenue / input.monthlyBudget;
    }
  }

  return {
    ok: true,
    projectedClicks,
    projectedLeads,
    projectedCpl,
    projectedCustomers,
    projectedCpa,
    projectedRevenue,
    projectedRoas,
  };
}
