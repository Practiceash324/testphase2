# Database & Backend Configuration Guide (Phase 3)

All Cloudflare resources are created and bound manually inside your own Cloudflare account.

## 1. D1 Database Tables (`src/db/migrations/0001_initial_schema.sql`)

28 relational tables covering:
- **Auth & RBAC:** `admin_users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `auth_challenges`, `webauthn_credentials`
- **Forms & Leads:** `form_definitions`, `form_fields`, `form_submissions`, `leads`, `lead_notes`, `newsletter_subscribers`
- **Content & Media:** `blog_posts`, `blog_categories`, `blog_tags`, `blog_post_tags`, `comments`, `media_assets`
- **Site Control:** `pages`, `navigation_items`, `site_settings`, `tools_config`, `redirects`
- **Reliability & Security:** `notifications`, `audit_logs`, `rate_limits`

Migrations never store raw passwords, session tokens, or API secrets. Session and challenge tokens are stored solely as SHA-256 hex digests.

## 2. Manual Cloudflare D1 Setup & Migrations

1. Create a D1 database in your Cloudflare dashboard or locally with Wrangler:
   ```bash
   npx wrangler d1 create ashish-mishra-db
   ```
2. Copy the returned `database_id` into `wrangler.jsonc` by uncommenting the `d1_databases` block (`binding: "DB"`, `migrations_dir: "src/db/migrations"`).
3. Apply migrations locally for testing:
   ```bash
   npx wrangler d1 migrations apply ashish-mishra-db --local
   ```
4. Optionally load the local-only development seed (never run on production):
   ```bash
   npx wrangler d1 execute ashish-mishra-db --local --file=src/db/seeds/dev_seed.sql
   ```
5. Apply migrations to production when ready:
   ```bash
   npx wrangler d1 migrations apply ashish-mishra-db --remote
   ```

### Rollback Considerations
- D1 SQLite does not support transactional `DOWN` migration rollbacks on every DDL change.
- Always add **forward-compatible numbered migrations** (e.g., `0003_...sql`) instead of editing applied migrations.
- Before risky production migrations, export a backup via:
  ```bash
  npx wrangler d1 export ashish-mishra-db --remote --output=backup.sql
  ```

## 3. Cloudflare R2 Storage Setup

1. Create a bucket named `ashish-mishra-media` in Cloudflare Dashboard → R2.
   *(Note: Cloudflare typically requires a payment method on file even to use the R2 free tier.)*
2. Uncomment the `r2_buckets` block in `wrangler.jsonc` (`binding: "MEDIA_BUCKET"`).
3. Upload helpers in `src/integrations/r2-storage.ts` enforce:
   - MIME allowlist: `image/jpeg`, `image/png`, `image/webp`, `image/avif`, `application/pdf` (SVG/HTML blocked against stored XSS).
   - Size caps: 5 MB images, 10 MB PDFs.
   - Prefix isolation: `public/YYYY/MM/<uuid>.<ext>` vs `private/YYYY/MM/<uuid>.<ext>`.
   - SHA-256 integrity checksum stored in D1 `media_assets`.

## 4. Secrets & Environment Variables

Store private secrets via Cloudflare Workers Secrets (or local `.dev.vars` excluded from Git):
```bash
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put SESSION_SECRET
```
Public/non-secret settings (`SITE_URL`, `EMAIL_FROM_ADDRESS`, `ADMIN_NOTIFICATION_EMAIL`, `TURNSTILE_SITE_KEY`) go in `wrangler.jsonc` `vars` or Cloudflare dashboard plaintext variables.

## 5. Backend Layer Separation

- **API endpoints:** `src/pages/api/`
- **Business services:** `src/features/submissions/service.ts`
- **Database client & errors:** `src/db/client.ts`, `src/db/errors.ts`, `src/db/types.ts`
- **Parameterized repositories:** `src/db/repositories/`
- **Validation, crypto & rate limits:** `src/security/`
- **External adapters:** `src/integrations/` (`r2-storage.ts`, `turnstile.ts`, `email.ts`)
