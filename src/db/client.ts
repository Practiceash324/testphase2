import type { CloudflareEnvBindings } from '../env';
import type { D1DatabaseLike } from './types';
import { ServiceUnavailableError } from './errors';

/**
 * Resolve Cloudflare Workers bindings safely from Astro runtime locals.
 * Returns null in local Node preview mode where Wrangler bindings are absent.
 */
export function getRuntimeEnv(locals: unknown): Partial<CloudflareEnvBindings> {
  if (!locals || typeof locals !== 'object') return {};
  const maybeRuntime = (locals as { runtime?: { env?: Partial<CloudflareEnvBindings> } }).runtime;
  return maybeRuntime?.env ?? {};
}

export function requireD1(locals: unknown): D1DatabaseLike {
  const env = getRuntimeEnv(locals);
  if (!env.DB) {
    throw new ServiceUnavailableError(
      'Database binding (DB) is not configured in this environment. Attach D1 in wrangler.jsonc and run migrations.',
    );
  }
  return env.DB as unknown as D1DatabaseLike;
}

export function getOptionalR2(locals: unknown): R2Bucket | null {
  const env = getRuntimeEnv(locals);
  return env.MEDIA_BUCKET ?? null;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
