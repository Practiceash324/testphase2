/**
 * Safe outbound webhook dispatcher readiness helper (Phase 7).
 * Enforces HTTPS-only public destinations, blocks private/loopback hosts,
 * signs payloads with HMAC-SHA256, and runs under a strict timeout.
 */

const BLOCKED_HOSTS = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  '169.254.169.254',
];

const PRIVATE_IP_RE =
  /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/;

export function isSafeWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (BLOCKED_HOSTS.includes(host)) return false;
    if (PRIVATE_IP_RE.test(host)) return false;
    if (host.endsWith('.local') || host.endsWith('.internal')) return false;
    return true;
  } catch {
    return false;
  }
}

export async function signWebhookPayload(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body)));
  return Array.from(sig)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface WebhookDispatchResult {
  ok: boolean;
  status: number;
  error?: string;
}

export async function dispatchSignedWebhook(params: {
  url: string;
  signingSecret: string;
  eventType: string;
  payload: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}): Promise<WebhookDispatchResult> {
  if (!isSafeWebhookUrl(params.url)) {
    return { ok: false, status: 0, error: 'Webhook URL must be a public HTTPS endpoint.' };
  }
  if (!params.signingSecret || params.signingSecret.length < 16) {
    return { ok: false, status: 0, error: 'Webhook signing secret is not configured.' };
  }

  const body = JSON.stringify({
    event: params.eventType,
    sentAt: new Date().toISOString(),
    data: params.payload,
  });
  const signature = await signWebhookPayload(params.signingSecret, body);

  const fetchFn = params.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetchFn(params.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-am-signature-sha256': signature,
        'x-am-event': params.eventType,
      },
      body,
      signal: controller.signal,
    });
    return {
      ok: res.ok,
      status: res.status,
      ...(res.ok ? {} : { error: `Webhook returned HTTP ${res.status}` }),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message.slice(0, 180) : 'Network failure',
    };
  } finally {
    clearTimeout(timer);
  }
}
