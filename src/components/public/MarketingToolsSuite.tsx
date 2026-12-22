import { useMemo, useState } from 'react';
import {
  buildUtmUrl,
  calculateCampaignPlan,
  calculateCpc,
  calculateRoas,
} from '../../features/tools/calculations';

type ToolTab = 'utm' | 'roas' | 'cpc' | 'planner';

function trackTool(tool: string, action: string) {
  const win = window as unknown as {
    amTrackEvent?: (event: string, params?: Record<string, unknown>) => void;
  };
  if (typeof win.amTrackEvent === 'function') {
    win.amTrackEvent('tool_interaction', { tool, action });
  }
}

function fmtNum(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function safeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

export default function MarketingToolsSuite() {
  const [activeTab, setActiveTab] = useState<ToolTab>('utm');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  // 1. UTM Builder State
  const [utmBase, setUtmBase] = useState('https://example.com/landing-page');
  const [utmSource, setUtmSource] = useState('google');
  const [utmMedium, setUtmMedium] = useState('cpc');
  const [utmCampaign, setUtmCampaign] = useState('brand-search');
  const [utmTerm, setUtmTerm] = useState('');
  const [utmContent, setUtmContent] = useState('');
  const [utmLower, setUtmLower] = useState(true);

  const utmResult = useMemo(
    () =>
      buildUtmUrl({
        baseUrl: utmBase,
        source: utmSource,
        medium: utmMedium,
        campaign: utmCampaign,
        term: utmTerm,
        content: utmContent,
        lowercase: utmLower,
      }),
    [utmBase, utmSource, utmMedium, utmCampaign, utmTerm, utmContent, utmLower],
  );

  // 2. ROAS Calculator State
  const [roasSpend, setRoasSpend] = useState('25000');
  const [roasRevenue, setRoasRevenue] = useState('100000');
  const [roasMargin, setRoasMargin] = useState('40');

  const roasResult = useMemo(
    () =>
      calculateRoas({
        adSpend: Number(roasSpend),
        revenue: Number(roasRevenue),
        profitMarginPercent: roasMargin.trim() ? Number(roasMargin) : undefined,
      }),
    [roasSpend, roasRevenue, roasMargin],
  );

  // 3. CPC Calculator State
  const [cpcSpend, setCpcSpend] = useState('15000');
  const [cpcClicks, setCpcClicks] = useState('600');
  const [cpcImpressions, setCpcImpressions] = useState('30000');
  const [cpcTargetBudget, setCpcTargetBudget] = useState('50000');

  const cpcResult = useMemo(
    () =>
      calculateCpc({
        adSpend: Number(cpcSpend),
        clicks: Number(cpcClicks),
        impressions: cpcImpressions.trim() ? Number(cpcImpressions) : undefined,
        targetBudget: cpcTargetBudget.trim() ? Number(cpcTargetBudget) : undefined,
      }),
    [cpcSpend, cpcClicks, cpcImpressions, cpcTargetBudget],
  );

  // 4. Campaign Planner State
  const [planBudget, setPlanBudget] = useState('50000');
  const [planCpc, setPlanCpc] = useState('25');
  const [planCvr, setPlanCvr] = useState('4');
  const [planCloseRate, setPlanCloseRate] = useState('15');
  const [planAov, setPlanAov] = useState('12000');

  const planResult = useMemo(
    () =>
      calculateCampaignPlan({
        monthlyBudget: Number(planBudget),
        expectedCpc: Number(planCpc),
        landingConversionRatePercent: Number(planCvr),
        leadToCustomerRatePercent: planCloseRate.trim() ? Number(planCloseRate) : undefined,
        averageOrderValue: planAov.trim() ? Number(planAov) : undefined,
      }),
    [planBudget, planCpc, planCvr, planCloseRate, planAov],
  );

  async function copyText(text: string, label: string, toolKey: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(`${label} copied to clipboard.`);
      trackTool(toolKey, 'copy');
      setTimeout(() => setCopiedMsg(null), 2400);
    } catch {
      setCopiedMsg('Copy permission denied by browser.');
    }
  }

  function exportPlanCsv() {
    if (!planResult.ok) return;
    const rows = [
      ['Metric', 'Value'],
      ['Monthly Budget', planBudget],
      ['Expected CPC', planCpc],
      ['Landing Conversion Rate (%)', planCvr],
      ['Projected Clicks', fmtNum(planResult.projectedClicks, 0)],
      ['Projected Leads', fmtNum(planResult.projectedLeads, 1)],
      ['Projected CPL', fmtNum(planResult.projectedCpl, 2)],
      ['Projected Customers', fmtNum(planResult.projectedCustomers, 1)],
      ['Projected CPA', fmtNum(planResult.projectedCpa, 2)],
      ['Projected Revenue', fmtNum(planResult.projectedRevenue, 2)],
      ['Projected ROAS', planResult.projectedRoas ? `${fmtNum(planResult.projectedRoas, 2)}x` : '—'],
    ];
    const csv = rows.map((r) => r.map(safeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'campaign-plan.csv';
    link.click();
    URL.revokeObjectURL(url);
    trackTool('campaign-planner', 'export_csv');
  }

  const tabs: Array<{ id: ToolTab; label: string }> = [
    { id: 'utm', label: '01. UTM Builder' },
    { id: 'roas', label: '02. ROAS Calculator' },
    { id: 'cpc', label: '03. CPC Calculator' },
    { id: 'planner', label: '04. Campaign Planner' },
  ];

  const inputCls =
    'mt-1.5 w-full rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-text)] focus:border-[var(--color-accent)] focus:outline-none';

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Marketing tools"
        className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-4"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setCopiedMsg(null);
                trackTool(tab.id, 'select_tab');
              }}
              className={`rounded-[var(--radius-md)] px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--color-accent)] text-[var(--color-accent-contrast)]'
                  : 'border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {copiedMsg && (
        <p
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-accent-soft)] px-4 py-2.5 text-sm text-[var(--color-text)]"
        >
          {copiedMsg}
        </p>
      )}

      {activeTab === 'utm' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-semibold text-[var(--color-text)]">UTM URL Builder</h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Create clean, consistent campaign links for GA4 and CRM attribution. Spaces automatically convert to hyphens.
            </p>
            <div>
              <label htmlFor="utm-base" className="block text-sm font-medium text-[var(--color-text)]">
                Destination URL *
              </label>
              <input id="utm-base" type="url" value={utmBase} onChange={(e) => setUtmBase(e.target.value)} className={inputCls} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="utm-source" className="block text-sm font-medium text-[var(--color-text)]">
                  utm_source *
                </label>
                <input id="utm-source" type="text" value={utmSource} onChange={(e) => setUtmSource(e.target.value)} placeholder="google, meta, linkedin" className={inputCls} />
              </div>
              <div>
                <label htmlFor="utm-medium" className="block text-sm font-medium text-[var(--color-text)]">
                  utm_medium *
                </label>
                <input id="utm-medium" type="text" value={utmMedium} onChange={(e) => setUtmMedium(e.target.value)} placeholder="cpc, paid-social, email" className={inputCls} />
              </div>
            </div>
            <div>
              <label htmlFor="utm-campaign" className="block text-sm font-medium text-[var(--color-text)]">
                utm_campaign *
              </label>
              <input id="utm-campaign" type="text" value={utmCampaign} onChange={(e) => setUtmCampaign(e.target.value)} placeholder="q1-lead-gen" className={inputCls} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="utm-term" className="block text-sm font-medium text-[var(--color-text)]">
                  utm_term (optional)
                </label>
                <input id="utm-term" type="text" value={utmTerm} onChange={(e) => setUtmTerm(e.target.value)} placeholder="tracking course" className={inputCls} />
              </div>
              <div>
                <label htmlFor="utm-content" className="block text-sm font-medium text-[var(--color-text)]">
                  utm_content (optional)
                </label>
                <input id="utm-content" type="text" value={utmContent} onChange={(e) => setUtmContent(e.target.value)} placeholder="video-variant-a" className={inputCls} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--color-text-muted)] cursor-pointer">
              <input type="checkbox" checked={utmLower} onChange={(e) => setUtmLower(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
              Force lowercase values (recommended for clean GA4 grouping)
            </label>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setUtmBase('https://example.com/landing-page');
                  setUtmSource('google');
                  setUtmMedium('cpc');
                  setUtmCampaign('brand-search');
                  setUtmTerm('');
                  setUtmContent('');
                }}
                className="btn-secondary cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="surface-card flex flex-col justify-between p-6 sm:p-8">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[0.06em] text-[var(--color-text-subtle)]">
                Generated URL
              </h3>
              {utmResult.ok && utmResult.url ? (
                <div className="mt-4 space-y-4">
                  <output className="block break-all rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 font-[var(--font-mono)] text-xs leading-relaxed text-[var(--color-text)]">
                    {utmResult.url}
                  </output>
                  <button
                    type="button"
                    onClick={() => void copyText(utmResult.url!, 'UTM URL', 'utm-builder')}
                    className="btn-primary cursor-pointer"
                  >
                    Copy Campaign URL
                  </button>
                </div>
              ) : (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {utmResult.error}
                </p>
              )}
            </div>
            <div className="mt-8 border-t border-[var(--color-border)] pt-4 text-xs leading-relaxed text-[var(--color-text-subtle)]">
              <strong className="text-[var(--color-text)]">Why it matters:</strong>{' '}
              Consistent lowercase UTM naming prevents split reports (e.g., <em>Facebook</em> vs <em>facebook</em>) across GA4, Google Ads, and CRM lead logs.
            </div>
          </div>
        </div>
      )}

      {activeTab === 'roas' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-semibold text-[var(--color-text)]">ROAS Calculator</h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Measure Return on Ad Spend and check whether campaigns clear your break-even margin threshold.
            </p>
            <div>
              <label htmlFor="roas-spend" className="block text-sm font-medium text-[var(--color-text)]">
                Ad Spend *
              </label>
              <input id="roas-spend" type="number" min="0" step="any" value={roasSpend} onChange={(e) => setRoasSpend(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="roas-rev" className="block text-sm font-medium text-[var(--color-text)]">
                Attributed Revenue *
              </label>
              <input id="roas-rev" type="number" min="0" step="any" value={roasRevenue} onChange={(e) => setRoasRevenue(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="roas-margin" className="block text-sm font-medium text-[var(--color-text)]">
                Gross Profit Margin % (optional)
              </label>
              <input id="roas-margin" type="number" min="1" max="100" step="any" value={roasMargin} onChange={(e) => setRoasMargin(e.target.value)} className={inputCls} />
            </div>
            <button
              type="button"
              onClick={() => {
                setRoasSpend('25000');
                setRoasRevenue('100000');
                setRoasMargin('40');
              }}
              className="btn-secondary cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="surface-card flex flex-col justify-between p-6 sm:p-8">
            {roasResult.ok ? (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                    <p className="text-xs text-[var(--color-text-subtle)]">ROAS Multiple</p>
                    <p className="mt-1 font-[var(--font-display)] text-3xl font-semibold tabular-nums text-[var(--color-text)]">
                      {fmtNum(roasResult.roasMultiple, 2)}x
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                    <p className="text-xs text-[var(--color-text-subtle)]">ROAS %</p>
                    <p className="mt-1 font-[var(--font-display)] text-3xl font-semibold tabular-nums text-[var(--color-text)]">
                      {fmtNum(roasResult.roasPercent, 0)}%
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                    <p className="text-xs text-[var(--color-text-subtle)]">Revenue − Ad Spend</p>
                    <p className="mt-1 font-[var(--font-display)] text-xl font-semibold tabular-nums text-[var(--color-text)]">
                      {fmtNum(roasResult.netReturn, 0)}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                    <p className="text-xs text-[var(--color-text-subtle)]">Break-Even ROAS</p>
                    <p className="mt-1 font-[var(--font-display)] text-xl font-semibold tabular-nums text-[var(--color-text)]">
                      {roasResult.breakEvenRoas ? `${fmtNum(roasResult.breakEvenRoas, 2)}x` : '—'}
                    </p>
                  </div>
                </div>
                {roasResult.estimatedGrossProfit !== undefined && (
                  <p className="text-sm text-[var(--color-text-muted)]">
                    Estimated gross profit after ad spend:{' '}
                    <strong className="tabular-nums text-[var(--color-text)]">
                      {fmtNum(roasResult.estimatedGrossProfit, 0)}
                    </strong>
                  </p>
                )}
              </div>
            ) : (
              <p role="alert" className="text-sm text-red-700">{roasResult.error}</p>
            )}
            <div className="mt-8 border-t border-[var(--color-border)] pt-4 text-xs leading-relaxed text-[var(--color-text-subtle)]">
              <strong className="text-[var(--color-text)]">Formula:</strong>{' '}
              ROAS = Revenue / Ad Spend. Break-Even ROAS = 100 / Profit Margin %.
            </div>
          </div>
        </div>
      )}

      {activeTab === 'cpc' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-semibold text-[var(--color-text)]">CPC Calculator</h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Calculate actual Cost Per Click, CTR, CPM, and expected click volume at a target budget.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cpc-spend" className="block text-sm font-medium text-[var(--color-text)]">
                  Ad Spend *
                </label>
                <input id="cpc-spend" type="number" min="0" step="any" value={cpcSpend} onChange={(e) => setCpcSpend(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="cpc-clicks" className="block text-sm font-medium text-[var(--color-text)]">
                  Clicks *
                </label>
                <input id="cpc-clicks" type="number" min="1" step="1" value={cpcClicks} onChange={(e) => setCpcClicks(e.target.value)} className={inputCls} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cpc-imp" className="block text-sm font-medium text-[var(--color-text)]">
                  Impressions (optional)
                </label>
                <input id="cpc-imp" type="number" min="0" step="1" value={cpcImpressions} onChange={(e) => setCpcImpressions(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="cpc-budget" className="block text-sm font-medium text-[var(--color-text)]">
                  Target Budget (optional)
                </label>
                <input id="cpc-budget" type="number" min="0" step="any" value={cpcTargetBudget} onChange={(e) => setCpcTargetBudget(e.target.value)} className={inputCls} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCpcSpend('15000');
                setCpcClicks('600');
                setCpcImpressions('30000');
                setCpcTargetBudget('50000');
              }}
              className="btn-secondary cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="surface-card flex flex-col justify-between p-6 sm:p-8">
            {cpcResult.ok ? (
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                  <p className="text-xs text-[var(--color-text-subtle)]">Cost Per Click (CPC)</p>
                  <p className="mt-1 font-[var(--font-display)] text-3xl font-semibold tabular-nums text-[var(--color-text)]">
                    {fmtNum(cpcResult.cpc, 2)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                  <p className="text-xs text-[var(--color-text-subtle)]">CTR</p>
                  <p className="mt-1 font-[var(--font-display)] text-3xl font-semibold tabular-nums text-[var(--color-text)]">
                    {cpcResult.ctrPercent !== null ? `${fmtNum(cpcResult.ctrPercent, 2)}%` : '—'}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                  <p className="text-xs text-[var(--color-text-subtle)]">CPM (per 1,000)</p>
                  <p className="mt-1 font-[var(--font-display)] text-xl font-semibold tabular-nums text-[var(--color-text)]">
                    {fmtNum(cpcResult.cpm, 2)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                  <p className="text-xs text-[var(--color-text-subtle)]">Projected Clicks</p>
                  <p className="mt-1 font-[var(--font-display)] text-xl font-semibold tabular-nums text-[var(--color-text)]">
                    {fmtNum(cpcResult.projectedClicksAtBudget, 0)}
                  </p>
                </div>
              </div>
            ) : (
              <p role="alert" className="text-sm text-red-700">{cpcResult.error}</p>
            )}
            <div className="mt-8 border-t border-[var(--color-border)] pt-4 text-xs leading-relaxed text-[var(--color-text-subtle)]">
              <strong className="text-[var(--color-text)]">Formula:</strong>{' '}
              CPC = Spend / Clicks · CTR = (Clicks / Impressions) × 100 · CPM = (Spend / Impressions) × 1,000.
            </div>
          </div>
        </div>
      )}

      {activeTab === 'planner' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-semibold text-[var(--color-text)]">Campaign Planning Utility</h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Project full-funnel volume from monthly ad spend through leads, customers, CPA, and estimated ROAS.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pl-budget" className="block text-sm font-medium text-[var(--color-text)]">
                  Monthly Budget *
                </label>
                <input id="pl-budget" type="number" min="1" step="any" value={planBudget} onChange={(e) => setPlanBudget(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="pl-cpc" className="block text-sm font-medium text-[var(--color-text)]">
                  Expected CPC *
                </label>
                <input id="pl-cpc" type="number" min="0.01" step="any" value={planCpc} onChange={(e) => setPlanCpc(e.target.value)} className={inputCls} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pl-cvr" className="block text-sm font-medium text-[var(--color-text)]">
                  Landing CVR % *
                </label>
                <input id="pl-cvr" type="number" min="0.1" max="100" step="any" value={planCvr} onChange={(e) => setPlanCvr(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="pl-close" className="block text-sm font-medium text-[var(--color-text)]">
                  Close Rate %
                </label>
                <input id="pl-close" type="number" min="0" max="100" step="any" value={planCloseRate} onChange={(e) => setPlanCloseRate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="pl-aov" className="block text-sm font-medium text-[var(--color-text)]">
                  Avg Order Value
                </label>
                <input id="pl-aov" type="number" min="0" step="any" value={planAov} onChange={(e) => setPlanAov(e.target.value)} className={inputCls} />
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <button type="button" onClick={exportPlanCsv} className="btn-primary cursor-pointer">
                Export Plan CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlanBudget('50000');
                  setPlanCpc('25');
                  setPlanCvr('4');
                  setPlanCloseRate('15');
                  setPlanAov('12000');
                }}
                className="btn-secondary cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="surface-card flex flex-col justify-between p-6 sm:p-8">
            {planResult.ok ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {[
                  { label: 'Projected Clicks', value: fmtNum(planResult.projectedClicks, 0) },
                  { label: 'Projected Leads', value: fmtNum(planResult.projectedLeads, 1) },
                  { label: 'Projected CPL', value: fmtNum(planResult.projectedCpl, 2) },
                  { label: 'Customers', value: fmtNum(planResult.projectedCustomers, 1) },
                  { label: 'Projected CPA', value: fmtNum(planResult.projectedCpa, 2) },
                  { label: 'Projected ROAS', value: planResult.projectedRoas ? `${fmtNum(planResult.projectedRoas, 2)}x` : '—' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                    <p className="text-xs text-[var(--color-text-subtle)]">{stat.label}</p>
                    <p className="mt-1 font-[var(--font-display)] text-xl font-semibold tabular-nums text-[var(--color-text)]">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p role="alert" className="text-sm text-red-700">{planResult.error}</p>
            )}
            <div className="mt-8 border-t border-[var(--color-border)] pt-4 text-xs leading-relaxed text-[var(--color-text-subtle)]">
              <strong className="text-[var(--color-text)]">Formula:</strong>{' '}
              Clicks = Budget / CPC · Leads = Clicks × CVR% · CPL = Budget / Leads · Customers = Leads × Close Rate% · Revenue = Customers × AOV.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
