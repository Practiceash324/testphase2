/**
 * Lightweight Web Crypto helpers compatible with Cloudflare Workers Free (10 ms CPU).
 * Sub-millisecond SHA-256 digests and CSPRNG tokens — no CPU-heavy custom crypto.
 */

const textEncoder = new TextEncoder();

export async function sha256Hex(value: string): Promise<string> {
  const data = textEncoder.encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256HexBytes(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomTokenBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Hash a client IP with a server-side salt so raw IPs are not stored in D1.
 */
export async function hashClientIp(ip: string, salt = 'default-salt'): Promise<string> {
  return sha256Hex(`${salt}:${ip.trim()}`);
}

/**
 * Constant-time string comparison for opaque tokens/signatures.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}
