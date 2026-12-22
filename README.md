# Ashish Mishra Platform (Phase 1: foundation)

Astro 7, TypeScript, React, Tailwind 4, Cloudflare Workers.

## Setup
Requires Node 22.12+ and npm.

    npm ci                      # install exact locked versions
    cp .env.example .env        # Windows PowerShell: copy .env.example .env

| Command | Purpose |
|---|---|
| `npm run dev` | Local development |
| `npm run check` | Type checking |
| `npm test` | Tests |
| `npm run build` | Production build |
| `npm run preview` | Run the build in the local Workers runtime (build first) |
| `npm run verify` | Check, test and build |

## Structure
    src/components/{public,admin,shared}  UI (empty until Phase 2/4)
    src/layouts   src/pages               Routes; pages/api = server endpoints
    src/features                          Business modules
    src/config    src/content             Toggles / editable content
    src/styles                            Design tokens (global.css; no Tailwind config file in v4)
    src/db  migrations                    D1 code and SQL (Phase 3)
    src/integrations  src/security        External services / security helpers
    tests  docs  public

## Environment
`PUBLIC_SITE_URL` is read at build time. It is the only variable now.
Future secrets go in `.dev.vars` locally and Cloudflare Worker secrets in production, never in Git.

## Git workflow
    git init -b main
    git add .
    git commit -m "Phase 1: foundation"
    git remote add origin <your-repository-url>
    git push -u origin main

Skip `git init` and `remote add` if your repository already exists. Commit `package-lock.json`.

## Cloudflare (Workers Builds, manual settings)
- Project type: **Worker**, not Pages. Its name must match `name` in `wrangler.jsonc`.
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Root directory: repository root
- Build variable: `PUBLIC_SITE_URL`
- Node version: taken from `.nvmrc`
- Output: `dist/client` (static files) and `dist/server` (Worker), configured by the adapter
- No D1, R2 or KV bindings in this phase
- After deploying, open `/api/health`; it should return `{"status":"ok"}`
