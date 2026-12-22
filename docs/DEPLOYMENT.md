# Cloudflare Deployment Preparation (Manual User Workflow)

All account-side operations are performed manually by the repository owner. No credentials or platform access are stored in this repo.

## 1. Cloudflare Workers Builds Configuration

In your Cloudflare Dashboard → Workers & Pages → your Worker → Settings → Builds:

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Worker name:** Must match `"name"` inside `wrangler.jsonc` (currently `"ashish-mishra-platform"`). If your Worker has a different name in Cloudflare, update `"name"` in `wrangler.jsonc` before pushing.
- **Node version:** `22` (minimum required by Astro 7 is `>= 22.23.4`).

## 2. Build Output Targets

Running `npm run build` generates:

- `dist/client/` — statically prerendered HTML, CSS, JS, and assets served by Workers Static Assets (`ASSETS` binding).
- `dist/server/` — Worker bundle entrypoint executed only for routes with `export const prerender = false;`.

## 3. Environment Variables & Secrets Checklist

| Variable | Type | When Needed |
| --- | --- | --- |
| `SITE_URL` | Plaintext var | Phase 1+ (canonical URLs & sitemap) |
| `PUBLIC_ENVIRONMENT` | Plaintext var | Phase 1+ (`production` / `preview` / `development`) |
| `TURNSTILE_SITE_KEY` | Plaintext var | Phase 3+ |
| `TURNSTILE_SECRET_KEY` | Secret | Phase 3+ |
| `RESEND_API_KEY` | Secret | Phase 3+ |
| `EMAIL_FROM_ADDRESS` | Plaintext var | Phase 3+ |
| `ADMIN_NOTIFICATION_EMAIL` | Plaintext var | Phase 3+ |
| `SESSION_SECRET` | Secret | Phase 4+ |
| `PUBLIC_GTM_ID`, `PUBLIC_GA4_MEASUREMENT_ID`, `PUBLIC_GOOGLE_ADS_ID`, `PUBLIC_META_PIXEL_ID` | Plaintext vars | Phase 6+ (consent-gated) |

## 4. Bindings Reserved for Phase 3

Uncomment in `wrangler.jsonc` only after you create the resources manually in Cloudflare:

- **D1 Database (`DB`)** — free tier supported; migrations live in `src/db/migrations/`.
- **R2 Bucket (`MEDIA_BUCKET`)** — free tier quota is generous, though Cloudflare typically requires a payment method on file to enable R2.

## 5. Pre-Deployment Hygiene Note

- Confirm no `.env`, `.dev.vars`, API tokens, or passwords are committed to Git.
- If you exported this project from AI Studio with prompt attachments under `public/assets/aistudio/`, move or delete that folder before deploying to production so prompt specification files are not publicly served.
