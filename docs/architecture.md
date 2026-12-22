# Decisions

1. **Free plans only.** Workers Free allows 10 ms CPU per request.
   Public pages are prerendered. Server rendering is opt-in per route.
2. **Sessions:** Astro KV sessions are off. Auth sessions will use D1.
3. **Images** are optimised at build time (no Images binding).
4. **Open, decide before Phase 4:** password hashing does not fit 10 ms in the Worker.
   a. Passwordless (Google sign-in or passkeys) with 2FA. Recommended.
   b. Passwords hashed inside a Durable Object. Needs testing on the Free plan.
   Hash strength will not be reduced.
5. **Phase 2/3:** admin-editable pages need a plan that keeps CPU low (caching or rebuilds).
6. `_headers` covers static files; `src/middleware.ts` covers server responses. CSP comes with tracking and admin work.
7. Pages are `noindex` until launch.

# Changelog
- 0.1.0: Phase 1 foundation.

## Phase 2
- Design is PROVISIONAL. Preview: `npm run dev`, then `/preview/` (all sections) or `/preview/hero/` (one).
- Home order/visibility/variant: `src/config/sections.ts`. Lock flags are stored but enforced only once admin exists.
- Copy: `src/content/`. Inner pages share `src/pages/[...slug].astro`.
- Before launch: set `indexable = true`; check the domain in `public/robots.txt`.
- 0.2.0: public website.
