import type { APIRoute } from 'astro';
import { getRuntimeEnv } from '../../db/client';

// Opt into Cloudflare Workers SSR execution while keeping public pages statically prerendered.
export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  const env = getRuntimeEnv(locals);

  const payload = {
    status: 'ok',
    service: 'ashish-mishra-platform',
    phase: 8,
    bindings: {
      d1Configured: Boolean(env.DB),
      r2Configured: Boolean(env.MEDIA_BUCKET),
      turnstileConfigured: Boolean(env.TURNSTILE_SECRET_KEY),
      emailConfigured: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM_ADDRESS),
    },
    timestamp: new Date().toISOString(),
  };

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
};
