import type { D1DatabaseLike, MediaAssetRecord } from '../types';
import { generateId } from '../client';

export interface CreateMediaAssetInput {
  objectKey: string;
  originalFilename: string;
  contentType: string;
  byteSize: number;
  visibility: 'public' | 'private';
  altText?: string;
  caption?: string;
  checksumSha256?: string | null;
  uploadedBy?: string | null;
}

export async function createMediaAsset(
  db: D1DatabaseLike,
  input: CreateMediaAssetInput,
): Promise<string> {
  const id = generateId('media');
  await db
    .prepare(
      `INSERT INTO media_assets (
         id, object_key, original_filename, content_type, byte_size,
         visibility, alt_text, caption, checksum_sha256, uploaded_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.objectKey,
      input.originalFilename,
      input.contentType,
      input.byteSize,
      input.visibility,
      input.altText ?? '',
      input.caption ?? '',
      input.checksumSha256 ?? null,
      input.uploadedBy ?? null,
    )
    .run();
  return id;
}

export async function listMediaAssets(
  db: D1DatabaseLike,
  visibility?: 'public' | 'private',
): Promise<MediaAssetRecord[]> {
  if (visibility) {
    const res = await db
      .prepare(
        `SELECT * FROM media_assets WHERE visibility = ? ORDER BY created_at DESC LIMIT 200`,
      )
      .bind(visibility)
      .all<MediaAssetRecord>();
    return res.results;
  }
  const res = await db
    .prepare(`SELECT * FROM media_assets ORDER BY created_at DESC LIMIT 200`)
    .all<MediaAssetRecord>();
  return res.results;
}
