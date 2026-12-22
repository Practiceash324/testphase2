# Ashish Mishra Personal Brand Platform

Modular personal-brand, consulting, training, content, lead-generation, admin CMS, analytics, and marketing-tools platform for **Ashish Mishra**, built on **Astro**, **React 19**, **Tailwind CSS v4**, and **Cloudflare Workers**.

> **Current Status:** Phases 1–8 implemented in code and verified with automated checks and builds. External Cloudflare bindings (`SITE_URL`, D1, R2, Turnstile, Resend, and optional tracking IDs) are intentionally left as placeholders for you to configure when deploying. Visual design presets remain provisional and previewable at `/preview/`.

## Documentation Map
- `docs/ARCHITECTURE.md` — Core architecture & Cloudflare Workers Free 10 ms CPU strategy
- `docs/DATABASE.md` — D1 schema, migrations, and R2 adapter guide
- `docs/SECURITY.md` — Passwordless auth, TOTP, 6-role RBAC matrix, and owner bootstrap steps
- `docs/CONTENT_AND_FORMS.md` — Form builder, lead workflow, Thank You gating, hybrid MDX/D1 blog, page locks, media library
- `docs/TRACKING.md` — Consent-first GTM/GA4/Ads/Meta event spec, attribution, and future CAPI/offline blueprint
- `docs/AUTOMATION.md` — Marketing tools formulas, registry, and safe outbound webhook helper
- `docs/QA_AND_LAUNCH_CHECKLIST.md` — Feature status matrix, security checklist, Git workflow, and Cloudflare launch guide
- `docs/DEPLOYMENT.md` — Step-by-step Cloudflare Workers Builds setup

## Commands
| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Local Astro dev server on port `3000` (Node mode) |
| `npm run dev:cf` | Local Astro dev server with Cloudflare `workerd` runtime (for D1/R2 in VS Code) |
| `npm run typecheck` | Run `astro check && tsc --noEmit` |
| `npm test` | Run Vitest automated test suite |
| `npm run build` | Build static assets + Cloudflare Worker bundle into `dist/` |
| `npm run clean` | Remove `dist/` and `.astro/` |

## Cloudflare Workers Builds Settings (When Ready)
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Worker name:** Match `"name"` in `wrangler.jsonc` (`ashish-mishra-platform`)

See `docs/QA_AND_LAUNCH_CHECKLIST.md` for full pre-deploy and post-deploy checklists (including removing `/public/assets/aistudio/` prompt files before going live).
