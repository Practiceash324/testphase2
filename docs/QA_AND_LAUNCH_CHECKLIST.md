# Final QA & Production Launch Checklist (Phase 8)

## 1. Feature Status Matrix
| Feature Area | Status | Notes |
| :--- | :--- | :--- |
| Public Website (20 routes + `/preview/`) | Implemented & tested | Provisional neutral design presets switchable at `/preview/`. |
| Cloudflare Workers / Astro Foundation | Implemented & tested | Static prerender default; SSR opt-in per route (10 ms CPU safe). |
| D1 Schema & Core Seed Migrations (`0001`, `0002`) | Implemented & tested | Verified idempotently with real SQLite (`node:sqlite`). |
| Passwordless Admin Auth, TOTP & 6-Role RBAC | Implemented & tested | Fails closed (`503`/`401`) when D1 is unbound; never bypasses auth. |
| Flexible Form Builder, Leads, Notes & Safe CSV Export | Implemented & tested | API routes + DB logic verified; live UI awaits D1 binding. |
| Unique Thank You Pages (4) with Single-Use Conversion Gating | Implemented & tested | `/thank-you/contact|consultation|training|newsletter/`. |
| Hybrid Blog CMS, Comments, Page Locks & Media Metadata | Implemented & tested | Enforces `designLocked` / `contentLocked` server-side. |
| Consent-First Analytics & Attribution (`GTM`/`GA4`/`Ads`/`Meta`) | Implemented & tested | Tags stay dormant until explicit opt-in; public IDs left blank for later. |
| Marketing Tools Suite (`/tools/`: UTM, ROAS, CPC, Planner) | Implemented & tested | Pure math helpers unit-tested; zero login required. |
| Signed Outbound Webhook Helper (n8n / Make / CRM ready) | Implemented & tested | HTTPS-only + private-IP block + HMAC-SHA256 signing. |
| Live Cloudflare D1, R2, Turnstile, Resend Connections | Manual setup later | Intentionally left as placeholders per user instruction. |
| Meta CAPI, Google Enhanced Conversions, GA4 Data API | Future development | Architecture documented in `docs/TRACKING.md`. |
| Future Academy Subdomain (`academy.ashishmishra.com`) | Reserved slot | Placeholder module in Admin; LMS not built. |

## 2. Security & Hygiene Summary
- Zero hardcoded secrets, passwords, or API keys in source or migrations.
- Only SHA-256 hashes of sign-in tokens and sessions stored in D1.
- `HttpOnly`, `SameSite=Lax`, `Secure` (on HTTPS) session and conversion cookies.
- Same-origin CSRF validation on state-changing routes.
- Strict CSP (`frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `no-store` & `noindex` on `/admin/*`, `/thank-you/*`, and `/api/*`.
- Parameterized SQL queries across all repositories.
- Formula-injection-safe CSV exports (`=`, `+`, `-`, `@`, `\t`, `\r` neutralized).
- Audit log metadata automatically strips secret/token/password keys.
- **Pre-deploy reminder**: Remove or move `/public/assets/aistudio/` so the uploaded prompt text files are not copied into `dist/client/`.

## 3. SEO & Accessibility Audit
- Unique `<title>`, `<meta name="description">`, canonical URLs, and Open Graph metadata via `BaseLayout.astro`.
- Homepage includes JSON-LD `Person` structured data using verified facts only.
- `sitemap-index.xml` automatically excludes `/admin/`, `/thank-you/`, and `/preview/`.
- `public/robots.txt` disallows `/admin/`, `/api/`, and `/thank-you/`.
- Semantic headings, skip-to-content link, keyboard focus outlines, high-contrast neutral surfaces, and `prefers-reduced-motion` support.

## 4. VS Code -> Git -> Cloudflare Workers Builds Workflow
> **Important**: Use **Cloudflare Workers Builds** (not GitHub Pages) so SSR endpoints (`/api/*`, `/admin/*`, `/thank-you/*`) and D1/R2 bindings work properly.

### Updating an Existing Repository
1. Open the project folder in **VS Code** and inspect changes (`git status`).
2. Run local checks:
   ```bash
   npm install
   npm run typecheck
   npm test
   npm run build
   ```
3. Stage, commit, and push:
   ```bash
   git add .
   git commit -m "feat: complete phases 5-8 forms, tracking, tools, and launch prep"
   git push
   ```
4. If initializing a brand-new repository instead, run `git init`, add your remote URL, then commit and push to `main`.

### Cloudflare Workers Builds Settings (Manual — When You're Ready)
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`
- **Worker name**: match `"name"` in `wrangler.jsonc` (`ashish-mishra-platform`).
- **Bindings to add later**: D1 (`DB`), R2 (`MEDIA_BUCKET`), and Worker secrets (`SESSION_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`, `ADMIN_NOTIFICATION_EMAIL`, `TURNSTILE_SECRET_KEY`, temporary `ADMIN_BOOTSTRAP_TOKEN`).
- **Optional public vars to add later**: `SITE_URL`, `PUBLIC_ENVIRONMENT`, `PUBLIC_GTM_ID`, `PUBLIC_GA4_MEASUREMENT_ID`, `PUBLIC_GOOGLE_ADS_ID`, `PUBLIC_META_PIXEL_ID`.

### Troubleshooting a Failed Build
- Check Node version is `>= 22.23.4`.
- Confirm `wrangler.jsonc` `"name"` matches your Cloudflare Worker name.
- Run `npm run clean && npm run build` locally to reproduce and read the exact error line.

## 5. Post-Deployment Verification Checklist
- [ ] Confirm `/` and key public pages load over HTTPS with HTTP `200`.
- [ ] Confirm `/api/health/` returns `200` and shows `d1Configured: true` once D1 is bound.
- [ ] Confirm `/robots.txt` and `/sitemap-index.xml` exclude `/admin/`, `/thank-you/`, and `/preview/`.
- [ ] Confirm `/admin/` redirects unauthenticated visitors to `/admin/login/`.
- [ ] Test a real form submission, confirm D1 row creation, Thank You redirect, and no duplicate event on refresh.
- [ ] Verify `/tools/` calculations and CSV export.
- [ ] Delete `ADMIN_BOOTSTRAP_TOKEN` after activating your owner account.
