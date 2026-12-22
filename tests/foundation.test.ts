import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import {
  PLATFORM_PHASES,
  PLANNED_DIRECTORY_MAP,
  SITE_CONFIG,
} from '@config/site';
import { GET as healthGet, prerender as healthPrerender } from '../src/pages/api/health';

const root = process.cwd();

describe('Phase 1 foundation configuration', () => {
  it('keeps design status provisional and brand positioning accurate', () => {
    expect(SITE_CONFIG.designStatus).toBe('provisional');
    expect(SITE_CONFIG.brandName).toBe('Ashish Mishra');
    expect(SITE_CONFIG.positioning.length).toBeGreaterThanOrEqual(3);
    expect(SITE_CONFIG.architecture.buildCommand).toBe('npm run build');
    expect(SITE_CONFIG.architecture.deployCommand).toBe('npx wrangler deploy');
  });

  it('tracks all 8 planned implementation phases', () => {
    expect(PLATFORM_PHASES).toHaveLength(8);
    for (const phase of PLATFORM_PHASES) {
      expect(phase.status).toBe('complete');
    }
  });

  it('creates all planned architecture directories', () => {
    for (const dir of PLANNED_DIRECTORY_MAP) {
      expect(existsSync(path.join(root, dir.path)), `Missing ${dir.path}`).toBe(true);
    }
  });

  it('defines matching wrangler.jsonc fields without hardcoded secrets', () => {
    const raw = readFileSync(path.join(root, 'wrangler.jsonc'), 'utf-8');
    expect(raw).toContain('"name": "ashish-mishra-platform"');
    expect(raw).toContain('"directory": "./dist/client"');
    expect(raw).toContain('"@astrojs/cloudflare/entrypoints/server"');
    expect(raw).not.toMatch(/sk_[a-zA-Z0-9]{10,}/);
    expect(raw).not.toMatch(/re_[a-zA-Z0-9]{10,}/);
  });

  it('ignores local secrets and build outputs in .gitignore', () => {
    const gitignore = readFileSync(path.join(root, '.gitignore'), 'utf-8');
    for (const entry of ['node_modules/', 'dist/', '.astro/', '.wrangler/', '.env', '.dev.vars', '!.env.example']) {
      expect(gitignore).toContain(entry);
    }
  });

  it('keeps .env.example free of real secrets', () => {
    const envExample = readFileSync(path.join(root, '.env.example'), 'utf-8');
    expect(envExample).toContain('TURNSTILE_SECRET_KEY=""');
    expect(envExample).toContain('RESEND_API_KEY=""');
    expect(envExample).toContain('SESSION_SECRET=""');
    expect(envExample).toContain('ADMIN_BOOTSTRAP_TOKEN=""');
  });

  it('keeps public health API route opted into SSR and returning valid JSON', async () => {
    expect(healthPrerender).toBe(false);
    const response = await healthGet({ locals: {} } as unknown as Parameters<typeof healthGet>[0]);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = (await response.json()) as {
      status: string;
      phase: number;
      service: string;
      bindings: { d1Configured: boolean; r2Configured: boolean };
    };
    expect(body.status).toBe('ok');
    expect(body.phase).toBe(8);
    expect(body.service).toBe('ashish-mishra-platform');
    expect(body.bindings.d1Configured).toBe(false);
    expect(body.bindings.r2Configured).toBe(false);
  });
});
