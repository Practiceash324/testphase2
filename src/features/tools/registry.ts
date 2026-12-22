/**
 * Modular Marketing Tools Registry (Phase 7).
 * Future calculators register here cleanly without rewriting page templates.
 */

export interface ToolRegistryItem {
  readonly slug: string;
  readonly name: string;
  readonly category: 'attribution' | 'calculator' | 'planning' | 'tracking';
  readonly status: 'active' | 'reserved';
  readonly description: string;
}

export const TOOL_REGISTRY: readonly ToolRegistryItem[] = [
  {
    slug: 'utm-builder',
    name: 'UTM Builder',
    category: 'attribution',
    status: 'active',
    description: 'Build clean, standardized campaign URLs with lowercase UTM parameters.',
  },
  {
    slug: 'roas-calculator',
    name: 'ROAS Calculator',
    category: 'calculator',
    status: 'active',
    description: 'Calculate Return on Ad Spend, net return, gross profit, and break-even ROAS.',
  },
  {
    slug: 'cpc-calculator',
    name: 'CPC Calculator',
    category: 'calculator',
    status: 'active',
    description: 'Estimate Cost Per Click, CTR, CPM, and projected click volume for any budget.',
  },
  {
    slug: 'campaign-planner',
    name: 'Campaign Planning Utility',
    category: 'planning',
    status: 'active',
    description: 'Model clicks, leads, CPL, customers, CPA, revenue, and ROAS before launching.',
  },
  // Reserved architecture slots for future expansion
  { slug: 'cpa-calculator', name: 'CPA Calculator', category: 'calculator', status: 'reserved', description: 'Reserved for future release.' },
  { slug: 'cpl-calculator', name: 'CPL Calculator', category: 'calculator', status: 'reserved', description: 'Reserved for future release.' },
  { slug: 'roi-calculator', name: 'ROI Calculator', category: 'calculator', status: 'reserved', description: 'Reserved for future release.' },
  { slug: 'conversion-rate-calculator', name: 'Conversion Rate Calculator', category: 'calculator', status: 'reserved', description: 'Reserved for future release.' },
  { slug: 'budget-planner', name: 'Marketing Budget Planner', category: 'planning', status: 'reserved', description: 'Reserved for future release.' },
] as const;
