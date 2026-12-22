import type { APIRoute } from 'astro';
import { getRuntimeEnv, requireD1 } from '../../../db/client';
import { AppError, toSafeErrorResponse } from '../../../db/errors';
import { handlePublicFormSubmission } from '../../../features/submissions/service';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  const requestId = crypto.randomUUID();

  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'Expected application/json request body.', 415, true);
    }

    const db = requireD1(locals);
    const env = getRuntimeEnv(locals);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('INVALID_JSON', 'Request body must be valid JSON.', 400, true);
    }

    const clientIp =
      request.headers.get('cf-connecting-ip') ??
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      null;

    const outcome = await handlePublicFormSubmission({
      db,
      env,
      rawBody,
      clientIp,
    });

    const headers = new Headers({
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-request-id': requestId,
    });

    // One-time HttpOnly conversion cookie (Phase 5/6 Thank You Page gating; zero PII in URL).
    if (outcome.conversionToken && !outcome.duplicate) {
      headers.append(
        'set-cookie',
        `am_conv_once=${outcome.conversionToken}; Path=/thank-you/; Max-Age=300; HttpOnly; Secure; SameSite=Lax`,
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        duplicate: outcome.duplicate,
        redirectPath: outcome.redirectPath,
        notificationStatus: outcome.notificationStatus,
        requestId,
      }),
      { status: outcome.duplicate ? 200 : 201, headers },
    );
  } catch (error) {
    return toSafeErrorResponse(error, requestId);
  }
};
