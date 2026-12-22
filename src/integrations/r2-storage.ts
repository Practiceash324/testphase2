import { ValidationError } from '../db/errors';
import { sha256HexBytes } from '../security/crypto';

/**
 * R2 Media Storage validation & key generation.
 * Enforces strict MIME allowlists, size limits, and public/private prefix separation.
 * SVG and HTML are intentionally excluded from public upload allowlists to prevent stored XSS.
 */

export const ALLOWED_MEDIA_MIME_TYPES: Record<string, { ext: string; maxBytes: number }> = {
  'image/jpeg': { ext: 'jpg', maxBytes: 5 * 1024 * 1024 },
  'image/png': { ext: 'png', maxBytes: 5 * 1024 * 1024 },
  'image/webp': { ext: 'webp', maxBytes: 5 * 1024 * 1024 },
  'image/avif': { ext: 'avif', maxBytes: 5 * 1024 * 1024 },
  'application/pdf': { ext: 'pdf', maxBytes: 10 * 1024 * 1024 },
};

export interface ValidatedUpload {
  readonly objectKey: string;
  readonly sanitizedFilename: string;
  readonly contentType: string;
  readonly byteSize: number;
  readonly visibility: 'public' | 'private';
  readonly checksumSha256: string;
}

export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? 'file';
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') return 'upload';
  return cleaned.slice(0, 80);
}

export function validateMediaUploadMetadata(input: {
  filename: string;
  contentType: string;
  byteSize: number;
  visibility: 'public' | 'private';
}): { ext: string; sanitizedFilename: string } {
  const policy = ALLOWED_MEDIA_MIME_TYPES[input.contentType];
  if (!policy) {
    throw new ValidationError('Unsupported file type.', {
      file: ['Allowed types: JPEG, PNG, WebP, AVIF, and PDF.'],
    });
  }
  if (!Number.isFinite(input.byteSize) || input.byteSize <= 0) {
    throw new ValidationError('File cannot be empty.', {
      file: ['Please select a non-empty file.'],
    });
  }
  if (input.byteSize > policy.maxBytes) {
    const mb = Math.round(policy.maxBytes / (1024 * 1024));
    throw new ValidationError(`File exceeds the ${mb} MB limit for ${input.contentType}.`, {
      file: [`Maximum allowed size is ${mb} MB.`],
    });
  }
  if (input.visibility !== 'public' && input.visibility !== 'private') {
    throw new ValidationError('Invalid visibility scope.');
  }
  return {
    ext: policy.ext,
    sanitizedFilename: sanitizeFilename(input.filename),
  };
}

export function buildR2ObjectKey(
  visibility: 'public' | 'private',
  ext: string,
  date = new Date(),
): string {
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const unique = crypto.randomUUID().replace(/-/g, '');
  return `${visibility}/${yyyy}/${mm}/${unique}.${ext}`;
}

export function isSafeR2Key(key: string): boolean {
  if (!key || key.includes('..') || key.includes('\\') || key.startsWith('/')) return false;
  return /^(public|private)\/\d{4}\/\d{2}\/[a-f0-9]{32}\.[a-z0-9]+$/.test(key);
}

export async function prepareR2Upload(
  bytes: Uint8Array,
  input: {
    filename: string;
    contentType: string;
    visibility: 'public' | 'private';
  },
): Promise<ValidatedUpload> {
  const { ext, sanitizedFilename } = validateMediaUploadMetadata({
    filename: input.filename,
    contentType: input.contentType,
    byteSize: bytes.byteLength,
    visibility: input.visibility,
  });
  const objectKey = buildR2ObjectKey(input.visibility, ext);
  const checksumSha256 = await sha256HexBytes(bytes);

  return {
    objectKey,
    sanitizedFilename,
    contentType: input.contentType,
    byteSize: bytes.byteLength,
    visibility: input.visibility,
    checksumSha256,
  };
}

export async function putValidatedObjectToR2(
  bucket: R2Bucket,
  upload: ValidatedUpload,
  bytes: Uint8Array,
): Promise<void> {
  if (!isSafeR2Key(upload.objectKey)) {
    throw new ValidationError('Generated object key failed safety validation.');
  }
  await bucket.put(upload.objectKey, bytes, {
    httpMetadata: {
      contentType: upload.contentType,
      cacheControl:
        upload.visibility === 'public'
          ? 'public, max-age=31536000, immutable'
          : 'private, no-store',
    },
    customMetadata: {
      originalFilename: upload.sanitizedFilename,
      visibility: upload.visibility,
      sha256: upload.checksumSha256,
    },
  });
}
