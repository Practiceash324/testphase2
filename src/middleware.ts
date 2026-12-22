import { defineMiddleware } from 'astro:middleware';
import { withSecurityHeaders } from './security/headers';

export const onRequest = defineMiddleware(async (_context, next) => withSecurityHeaders(await next()));
