/**
 * Baseline HTTP security headers for admin and API responses.
 */
export function applySecurityHeaders(headers: Headers, isSensitive = false): Headers {
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  headers.set(
    'content-security-policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';",
  );
  if (isSensitive) {
    headers.set('cache-control', 'no-store, max-age=0');
    headers.set('x-robots-tag', 'noindex, nofollow');
  }
  return headers;
}

export function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = applySecurityHeaders(
    new Headers({
      'content-type': 'application/json; charset=utf-8',
      ...extraHeaders,
    }),
    true,
  );
  return new Response(JSON.stringify(body), { status, headers });
}
