# Architecture Decisions (Phase 1)

## 1. Hybrid Rendering for Cloudflare Workers Free (10 ms CPU Budget)

- Astro is configured with `output: 'static'` and the `@astrojs/cloudflare` adapter.
- Public marketing, legal, and content pages are **statically prerendered** into `dist/client/` and served directly from Cloudflare Workers Static Assets with zero Worker CPU cost.
- Dynamic routes and API endpoints (`/api/*`, future `/admin/*`) opt into Worker execution explicitly via:
  ```ts
  export const prerender = false;
  ```
- Image optimization uses `{ build: 'compile', runtime: 'passthrough' }` so static images optimize at build time without requiring a paid runtime Cloudflare Images binding.
- Build-time prerendering uses `prerenderEnvironment: 'node'` so static pages build reliably across CI/container CPUs without requiring `workerd` CPU instructions; runtime SSR endpoints still compile for Cloudflare Workers.
- Astro's default KV session driver is disabled (`session: false`) so Cloudflare does not auto-provision an unexpected KV namespace. Auth sessions will be stored in D1 in Phase 4.

## 2. Why `@astrojs/cloudflare` v14.4.x

- `@astrojs/cloudflare@15.0.0` removed support for `wrangler.jsonc` in favour of `cloudflare.config.ts`.
- Per the approved deployment override (`wrangler.jsonc` name matched to Worker name, `npm run build` + `npx wrangler deploy`), this repository pins `@astrojs/cloudflare@14.4.11`, which supports Astro 7, Wrangler 4, and `wrangler.jsonc` natively.
- TypeScript is pinned to `6.0.3` to match `@astrojs/check@0.9.x` peer requirements (`^5.0.0 || ^6.0.0`).

## 3. Separation of Concerns

1. **Component structure:** `src/components/{public,admin,shared}/` and `src/layouts/`.
2. **Content:** Separated from markup (`src/config/`, future `src/content/` MDX, and Phase 3 D1 tables).
3. **Styling:** Tokenized in `src/styles/tokens.css` and consumed via `src/styles/global.css`. Visual identity stays provisional until Phase 2 approval.
4. **Configuration:** `src/config/site.ts`, `astro.config.mjs`, `wrangler.jsonc`.
5. **Business logic & security:** Reserved in `src/features/`, `src/db/`, `src/integrations/`, and `src/security/`.

## 4. Planned Auth Strategy Note (Before Phase 4)

Because strong password hashing (Argon2/scrypt/high-round PBKDF2) can exceed the **10 ms CPU** limit on Cloudflare Workers Free, Phase 4 should adopt **passwordless authentication** (e.g., Web Crypto HMAC/SHA-256 magic links via Resend and/or Passkeys/WebAuthn + optional TOTP) rather than CPU-heavy password hashing. Confirm the final choice before Phase 4 begins.
