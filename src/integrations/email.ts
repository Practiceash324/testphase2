/**
 * Transactional email adapter (Resend-compatible HTTPS API).
 * Designed so email failure NEVER throws away a lead already stored in D1.
 */

export interface EmailSendRequest {
  readonly apiKey?: string;
  readonly from?: string;
  readonly to: readonly string[];
  readonly subject: string;
  readonly text: string;
  readonly replyTo?: string;
  readonly fetchImpl?: typeof fetch;
}

export interface EmailSendResult {
  readonly ok: boolean;
  readonly status: 'sent' | 'failed' | 'skipped_unconfigured';
  readonly providerMessageId?: string;
  readonly error?: string;
}

export async function sendTransactionalEmail(
  request: EmailSendRequest,
): Promise<EmailSendResult> {
  const apiKey = request.apiKey?.trim();
  const from = request.from?.trim();
  if (!apiKey || !from || request.to.length === 0) {
    return { ok: false, status: 'skipped_unconfigured', error: 'Email provider not configured' };
  }

  const fetchFn = request.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: request.to,
        subject: request.subject,
        text: request.text,
        ...(request.replyTo ? { reply_to: request.replyTo } : {}),
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        status: 'failed',
        error: `Provider returned HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as { id?: string };
    return {
      ok: true,
      status: 'sent',
      providerMessageId: data.id,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'failed',
      error: err instanceof Error ? err.message.slice(0, 200) : 'Network failure',
    };
  } finally {
    clearTimeout(timeout);
  }
}
