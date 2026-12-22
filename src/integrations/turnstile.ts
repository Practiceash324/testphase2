/**
 * Cloudflare Turnstile server-side verification adapter.
 * When TURNSTILE_SECRET_KEY is not configured (e.g. local dev), returns skipped.
 * When configured, missing or invalid tokens are strictly rejected.
 */

export interface TurnstileVerificationResult {
  readonly ok: boolean;
  readonly status: 'verified' | 'failed' | 'missing_token' | 'skipped_unconfigured';
  readonly errorCodes?: readonly string[];
}

export async function verifyTurnstileToken(params: {
  secretKey?: string;
  token?: string;
  remoteIp?: string;
  fetchImpl?: typeof fetch;
}): Promise<TurnstileVerificationResult> {
  const secret = params.secretKey?.trim();
  if (!secret) {
    return { ok: true, status: 'skipped_unconfigured' };
  }

  const token = params.token?.trim();
  if (!token) {
    return { ok: false, status: 'missing_token' };
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const body = new URLSearchParams();
    body.set('secret', secret);
    body.set('response', token);
    if (params.remoteIp) body.set('remoteip', params.remoteIp);

    const res = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, status: 'failed', errorCodes: [`http_${res.status}`] };
    }

    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (data.success === true) {
      return { ok: true, status: 'verified' };
    }
    return {
      ok: false,
      status: 'failed',
      errorCodes: data['error-codes'] ?? ['verification_failed'],
    };
  } catch {
    return { ok: false, status: 'failed', errorCodes: ['network_or_timeout'] };
  } finally {
    clearTimeout(timeout);
  }
}
