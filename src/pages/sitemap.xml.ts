import type { APIRoute } from 'astro';
import { pages } from '../content/pages';
export const GET: APIRoute = ({ site }) => new Response(
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${
    ['', ...pages.map((p) => `${p.path}/`)].map((p) => `<url><loc>${new URL(p, site).href}</loc></url>`).join('')}</urlset>`,
  { headers: { 'Content-Type': 'application/xml' } });
