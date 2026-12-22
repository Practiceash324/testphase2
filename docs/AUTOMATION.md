# Marketing Tools & Automation Architecture (Phase 7)

## 1. Live Zero-Login Tools (`/tools/`)
All calculations execute cleanly in the browser via pure helpers in `src/features/tools/calculations.ts`:

| Tool | Formula / Logic | Extra Capabilities |
| :--- | :--- | :--- |
| **UTM Builder** | Validates `http(s)` URL; normalizes whitespace to hyphens and optional lowercase; sets `utm_source`, `utm_medium`, `utm_campaign`, optional `utm_term` & `utm_content`. | Copy URL, Reset |
| **ROAS Calculator** | `ROAS = Revenue / Ad Spend`; `ROAS % = ROAS × 100`; `Break-Even ROAS = 100 / Margin %`; `Gross Profit = Revenue × (Margin% / 100) - Spend`. | Optional profit margin analysis, Reset |
| **CPC Calculator** | `CPC = Spend / Clicks`; `CTR = (Clicks / Impressions) × 100`; `CPM = (Spend / Impressions) × 1,000`; `Projected Clicks = floor(Target Budget / CPC)`. | Target budget projection, Reset |
| **Campaign Planning Utility** | `Clicks = Budget / CPC`; `Leads = Clicks × CVR%`; `CPL = Budget / Leads`; `Customers = Leads × Close Rate%`; `CPA = Budget / Customers`; `Revenue = Customers × AOV`; `ROAS = Revenue / Budget`. | Safe CSV export, Reset |

## 2. Reserved Future Tools (`src/features/tools/registry.ts`)
Pre-registered slots (not yet implemented): CPA Calculator, CPL Calculator, ROI Calculator, Conversion Rate Calculator, and Marketing Budget Planner.

## 3. Admin Controls (`/api/admin/tools/`)
Authorized users with `tools:write` can update visibility (`enabled`), descriptions, categories, and display order stored in `tools_config`.

## 4. Automation & Webhook Readiness (`src/integrations/webhooks.ts`)
- Ready for future CRM, email sequences, n8n, or Make automations via `dispatchSignedWebhook()`.
- Security controls built in: **HTTPS-only** public endpoints (blocks `localhost`, loopback, link-local, and private IP ranges), **HMAC-SHA256** payload signing (`x-am-signature-sha256`), 5-second abort timeout, and zero arbitrary executable code.
- **Note**: Outbound webhooks and CRM sync are helper-ready only — no external automation endpoint is connected until you add your own webhook URL and signing secret later.
