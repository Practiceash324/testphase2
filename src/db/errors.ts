/**
 * Safe application error types separating internal diagnostics from public HTTP responses.
 * Never expose SQL strings, stack traces, or environment values to callers.
 */

export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly exposeMessage: boolean;

  constructor(code: string, message: string, status = 500, exposeMessage = false) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.exposeMessage = exposeMessage;
  }
}

export class ValidationError extends AppError {
  readonly details: Record<string, string[]>;

  constructor(message: string, details: Record<string, string[]> = {}) {
    super('VALIDATION_ERROR', message, 400, true);
    this.details = details;
  }
}

export class RateLimitError extends AppError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds = 60) {
    super('RATE_LIMITED', 'Too many requests. Please try again later.', 429, true);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Backend service is not yet configured for this environment.') {
    super('SERVICE_UNAVAILABLE', message, 503, true);
    this.name = 'ServiceUnavailableError';
  }
}

export function toSafeErrorResponse(error: unknown, requestId: string): Response {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-request-id': requestId,
  };

  if (error instanceof ValidationError) {
    return new Response(
      JSON.stringify({ error: error.code, message: error.message, details: error.details, requestId }),
      { status: error.status, headers },
    );
  }

  if (error instanceof RateLimitError) {
    return new Response(
      JSON.stringify({ error: error.code, message: error.message, requestId }),
      {
        status: error.status,
        headers: { ...headers, 'retry-after': String(error.retryAfterSeconds) },
      },
    );
  }

  if (error instanceof AppError) {
    return new Response(
      JSON.stringify({
        error: error.code,
        message: error.exposeMessage ? error.message : 'An unexpected error occurred.',
        requestId,
      }),
      { status: error.status, headers },
    );
  }

  // Log safe summary server-side only (no secrets/payloads).
  console.error(`[${requestId}] Unhandled backend error`, error instanceof Error ? error.message : 'unknown');
  return new Response(
    JSON.stringify({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.', requestId }),
    { status: 500, headers },
  );
}
