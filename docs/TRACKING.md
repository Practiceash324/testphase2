# Analytics & Advanced Tracking Specification (Phase 6)

## 1. Consent-First Architecture
- Non-essential scripts (GTM, GA4, Google Ads, Meta Pixel) **never load** until the visitor clicks **Accept all** in `ConsentAndTracking.astro`.
- Decisions persist in `localStorage` under `am_consent_v1`.
- Optional public tag IDs are read at build time from `.env` / Cloudflare build variables: `PUBLIC_GTM_ID`, `PUBLIC_GA4_MEASUREMENT_ID`, `PUBLIC_GOOGLE_ADS_ID`, `PUBLIC_META_PIXEL_ID`. Leaving them blank is safe and produces zero network requests.
- Admin routes (`/admin/*`) never load marketing tags.

## 2. Unified Event Specification (`src/lib/tracking.ts`)
| Event Name | Trigger | Allowed Non-PII Parameters |
| :--- | :--- | :--- |
| `page_view` | After consent is granted | `page_path` |
| `cta_click` | Clicking `.btn-primary` / `.btn-secondary` | `cta_label`, `cta_href` |
| `contact_interaction` | First focus inside enquiry form | `interaction` |
| `form_submit` | Server-verified `/thank-you/contact/` | `form_type`, `conversion_source` |
| `consultation_request` | Server-verified `/thank-you/consultation/` | `form_type`, `conversion_source` |
| `training_enquiry` | Server-verified `/thank-you/training/` | `form_type`, `conversion_source` |
| `newsletter_subscribe` | Server-verified `/thank-you/newsletter/` | `form_type`, `conversion_source` |
| `tool_interaction` | Tool tab switch, copy, or CSV export | `tool`, `action` |

All event payloads pass through a PII filter stripping `email`, `phone`, `mobile`, `name`, `message`, `address`, `password`, `token`, and `secret`.

## 3. Attribution Capture
First-touch `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `landing_page`, and `referrer` are stored in `sessionStorage` (`am_attribution_v1`) and sent alongside form and newsletter submissions into Cloudflare D1 (`leads` and `form_submissions`).

## 4. Deduplication Safeguards
- Form conversions require an atomic single-use `am_conv_once` cookie verified in D1 (`conversion_fired_at IS NULL`). Direct visits and refreshes never re-fire.
- Client helper deduplicates non-repeating events per page view.

## 5. Future Server-Side Tracking Architecture (Not Yet Active)
When you later choose to enable server-side measurement, follow this blueprint (none of these external integrations are active yet):
- **Meta Conversions API (CAPI)**: Hash PII with SHA-256 server-side using a dedicated Cloudflare secret, send shared `event_id` matching the browser event for deduplication.
- **Google Ads Enhanced / Offline Conversions**: Export qualified/won leads from D1 with hashed email/phone and `gclid` once added to attribution capture.
- **GA4 Reporting in Admin**: Connect a server-side service account credential via Worker secrets to populate the Analytics tab directly from the GA4 Data API.
