import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

const siteUrl = process.env.SITE_URL || 'https://ashishmishra.com';
// Allows `npm run dev` to run via Node on CPUs where Cloudflare's `workerd` binary
// crashes with SIGILL (e.g. cloud preview containers). `astro build` and `npm run dev:cf`
// always enable the `@astrojs/cloudflare` adapter.
const isDevCommand = process.argv.includes('dev');
const useNodeDev = isDevCommand && process.env.ASTRO_NODE_DEV === '1';

export default defineConfig({
  site: siteUrl,
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  // Hybrid-ready strategy for Cloudflare Workers Free (10 ms CPU limit):
  // Pages are statically prerendered by default; server routes opt in via
  // `export const prerender = false;` (e.g. /api/*, dynamic /admin/*).
  output: 'static',
  trailingSlash: 'always',
  ...(useNodeDev
    ? {}
    : {
        adapter: cloudflare({
          // Build-time image optimization avoids paid runtime Cloudflare Images bindings.
          imageService: {
            build: 'compile',
            runtime: 'passthrough',
          },
          // Build-time prerendering via Node avoids workerd CPU instruction crashes on
          // constrained build containers; production SSR routes still compile to Cloudflare Workers.
          prerenderEnvironment: 'node',
        }),
      }),
  // Disable Astro's default KV session binding so Cloudflare does not auto-provision
  // an unused KV namespace. Auth sessions will use D1 in Phase 4.
  session: false,
  integrations: [
    react(),
    mdx(),
    sitemap({
      filter: (page) =>
        !page.includes('/admin/') &&
        !page.includes('/thank-you/') &&
        !page.includes('/preview/'),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    ...(useNodeDev
      ? {
          server: {
            allowedHosts: true,
            hmr: process.env.DISABLE_HMR !== 'true',
            watch: process.env.DISABLE_HMR === 'true' ? null : {},
          },
        }
      : {}),
  },
  security: {
    checkOrigin: true,
  },
});
