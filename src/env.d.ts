/// <reference types="astro/client" />
/// <reference types="@astrojs/cloudflare/types.d.ts" />

export interface CloudflareEnvBindings {
  ASSETS: Fetcher;
  SITE_URL: string;
  PUBLIC_ENVIRONMENT: string;
  // Phase 3 bindings (uncommented in wrangler.jsonc once provisioned):
  DB?: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM_ADDRESS?: string;
  ADMIN_NOTIFICATION_EMAIL?: string;
  SESSION_SECRET?: string;
  ADMIN_BOOTSTRAP_TOKEN?: string;
}

declare global {
  interface Window {
    amTrackEvent?: (eventName: string, params?: Record<string, unknown>) => void;
  }
}
