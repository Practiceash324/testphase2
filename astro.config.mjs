import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Pages are prerendered by default to protect the Workers Free CPU limit.
// Add `export const prerender = false` only where a request needs server code.
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://ashishmishra.com',
  trailingSlash: 'ignore',
  adapter: cloudflare({ imageService: 'compile' }),
  integrations: [react()],
  session: false,
  vite: { plugins: [tailwindcss()] },
});
