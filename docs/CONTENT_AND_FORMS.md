# Forms, Leads, Thank You Pages & Content Management (Phase 5)

## 1. Flexible Form Builder & Templates
- Admin API: `/api/admin/forms/` (`GET` `forms:read`, `POST`/`PATCH` `forms:write`).
- Supports creating, duplicating, updating, toggling `draft` / `active` / `inactive`, reordering fields, notification recipients, confirmation flag, file-upload flag, and Thank You page routing without source-code edits.
- Seeded templates (`0002_seed_core_defaults.sql`): `contact`, `consultation`, `training`, `course-registration`, and `newsletter`.
- Supported field types: `text`, `email`, `phone`, `number`, `textarea`, `dropdown`, `radio`, `checkbox`, `date`, `url`, `hidden_attribution`, and `file`.

## 2. Submission Workflow
1. Client-side validation & consent checkbox (`ContactForm.astro`, `NewsletterForm.astro`).
2. First-touch campaign attribution attached from `sessionStorage` (`am_attribution_v1`).
3. Server-side validation, sanitization, rate limiting, Turnstile verification (when configured), and duplicate detection (`/api/forms/submit/`, `/api/newsletter/subscribe/`).
4. Record saved to Cloudflare D1 (`form_submissions` + `leads` or `newsletter_subscribers`) **before** attempting email delivery.
5. Email failures are logged safely in `notifications` and `form_submissions.notification_last_error` without losing saved leads; admins can retry from `/api/admin/leads/`.
6. Response returns a safe relative Thank You path with zero personal data in the URL.

## 3. Unique Thank You Pages (`/thank-you/[type]/`)
- Four dedicated experiences: `contact`, `consultation`, `training`, and `newsletter`.
- Marked `noindex, nofollow` and `Cache-Control: no-store`.
- Conversion events fire **only** when a valid, unused `am_conv_once` HttpOnly cookie matches an unconsumed `form_submissions.conversion_token_hash` in D1. Direct visits and page refreshes never double-fire conversions.

## 4. Leads & Safe Export
- `/api/admin/leads/` (`GET` `leads:read`, `PATCH` `leads:write`): search, filter by status/form slug, assign, add notes (`lead_notes`), and retry notifications.
- `/api/admin/leads/export/` (`GET` `leads:export`): formula-injection-safe CSV download (`src/security/csv.ts`) audited in `audit_logs`.

## 5. Hybrid Blog Workflow (Git MDX vs D1 CMS)
- **Git-managed MDX (`source_type: 'mdx'`)**: Best for code-heavy GA4, GTM, data layer, and server-side tracking walkthroughs authored in VS Code and prerendered at build time.
- **Admin-managed D1 posts (`source_type: 'd1'`)**: Managed via `/api/admin/blog/` supporting `draft`, `scheduled`, `published`, and `archived` statuses, SEO metadata, and comment moderation (`/api/admin/comments/`).

## 6. Page Sections, Locking & Media Library
- `/api/admin/pages/` supports section ordering, visibility toggles, SEO metadata, default restoration (`default_sections_json`), and `designLocked` / `contentLocked` enforcement (only roles with `pages:lock` can modify locked sections). Arbitrary code editing is disallowed.
- `/api/admin/media/` sanitizes filenames, enforces MIME/size limits, separates `public/` vs `private/` R2 keys, and manages alt text/captions.
