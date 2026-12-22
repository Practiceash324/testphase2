# Security & Access Control Architecture (Phase 4)

## 1. Passwordless Authentication (Cloudflare Workers Free 10 ms CPU Budget)
- **Sign-in method**: Single-use magic-link tokens (`auth_challenges` table in D1) plus optional RFC 6238 TOTP (6-digit authenticator app code).
- **Why passwordless**: Slow password-hashing algorithms can exceed Cloudflare Workers Free's **10 ms CPU budget** per request. Web Crypto `SHA-256` and `HMAC-SHA1` TOTP complete in sub-millisecond CPU time.
- **Token handling**: Raw tokens are sent only inside the one-time email link and never stored. Only SHA-256 hex digests are persisted in `auth_challenges` and `sessions`.
- **Single-use & TTL**: Challenges expire after **15 minutes** (24 hours for team invites) and are consumed atomically (`UPDATE ... WHERE consumed_at IS NULL`) so reused links fail closed.
- **Enumeration protection**: `/api/auth/request-link/` returns a generic `200 OK` message regardless of whether an email exists, is invited, or is inactive.
- **Rate limiting**: D1-backed fixed-window limits throttle both magic-link requests and verification attempts per hashed IP and email.

## 2. Server-Managed Sessions & Cookies
- Sessions are stored in D1 (`sessions` table) with a **7-day TTL** and hashed tokens only.
- Cookies use `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` on HTTPS origins.
- API clients may alternatively pass `Authorization: Bearer <token>`.
- Suspending or deactivating a team member immediately revokes all active sessions for that account.
- Every sensitive admin/API response applies `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and a strict `Content-Security-Policy` with `frame-ancestors 'none'`.

## 3. CSRF Protection
- State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify that the `Origin` header matches `X-Forwarded-Host` / `Host`.
- Explicit `Authorization: Bearer` requests without cookie auth are permitted for scripted/API access.

## 4. Six-Role RBAC Permission Matrix
Permissions are seeded idempotently in `src/db/migrations/0002_seed_core_defaults.sql` and enforced **server-side** on every `/api/admin/*` route via `requirePermission(db, request, permissionKey)`.

| Role | Slug | Granted Capabilities |
| :--- | :--- | :--- |
| Owner | `owner` | Full access (all 23 permissions), including `security:manage`, `pages:lock`, and inviting/modifying other owners. |
| Admin | `admin` | Broad operational control (21 permissions); excludes `security:manage` and `pages:lock`. Cannot assign or modify `owner`. |
| Editor | `editor` | `overview:read`, `blog:read`, `blog:write`, `pages:write`, `media:read`, `media:write`, `seo:write`. |
| Lead Manager | `lead_manager` | `overview:read`, `forms:read`, `leads:read`, `leads:write`, `leads:export`, `newsletter:manage`. |
| Moderator | `moderator` | `overview:read`, `blog:read`, `comments:moderate`. |
| Analyst | `analyst` | Read-only: `overview:read`, `analytics:read`. |

### Additional Team Safeguards
- Non-owners cannot invite, promote to, demote, suspend, or deactivate an `owner` account.
- The system prevents demoting, suspending, or deactivating the **last active `owner`** account.
- Audit log metadata automatically strips any keys matching `password`, `secret`, `token`, `apiKey`, `authorization`, or `cookie`.

## 5. Initial Owner Bootstrap (Manual — User-Controlled)
No default admin user, password, or bypass exists in code or migrations. Once you create and migrate your Cloudflare D1 database:

### Option A — One-Time Bootstrap Token
1. Set a temporary random secret in your Cloudflare Worker secrets (at least 16 characters):
   - `npx wrangler secret put ADMIN_BOOTSTRAP_TOKEN`
2. Also set `SESSION_SECRET`, `RESEND_API_KEY`, and `EMAIL_FROM_ADDRESS`.
3. Send a `POST` request to `/api/auth/request-link/` with `{ "email": "you@yourdomain.com", "displayName": "Ashish Mishra", "bootstrapToken": "<secret>" }`.
4. Only works when **zero active owners** exist in D1. Activate your account via the emailed link, then delete `ADMIN_BOOTSTRAP_TOKEN` (`npx wrangler secret delete ADMIN_BOOTSTRAP_TOKEN`).

### Option B — Direct D1 Insert via Wrangler
Insert one row into `admin_users` (status `'invited'`) and link it to `'role_owner'` in `user_roles`, then request a magic link at `/admin/login/`.

## 6. Fail-Closed Preview Behaviour
When `DB` (Cloudflare D1) is not bound (such as during static/Node preview), `/admin/` returns HTTP **503** with setup instructions and never bypasses authentication or shows fabricated records. All `/api/admin/*` endpoints fail closed with `503` (missing D1) or `401` (unauthenticated).
