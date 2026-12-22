/**
 * RFC 6238 TOTP verification using Web Crypto HMAC-SHA1.
 * Lightweight sub-millisecond CPU — safe on Cloudflare Workers Free (10 ms CPU).
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function decodeBase32(input: string): Uint8Array {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]!);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

export async function generateTotpCode(
  base32Secret: string,
  epochSeconds = Math.floor(Date.now() / 1000),
  stepSeconds = 30,
): Promise<string> {
  const keyBytes = decodeBase32(base32Secret);
  if (keyBytes.length === 0) throw new Error('Invalid TOTP secret');

  const counter = Math.floor(epochSeconds / stepSeconds);
  const counterBytes = new Uint8Array(8);
  let remaining = counter;
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }

  const keyCopy = new Uint8Array(keyBytes.byteLength);
  keyCopy.set(keyBytes);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyCopy,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );

  const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, counterBytes));
  const offset = (hmac[hmac.length - 1] ?? 0) & 0x0f;
  const codeInt =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);

  return String(codeInt % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(
  base32Secret: string,
  code: string,
  epochSeconds = Math.floor(Date.now() / 1000),
  allowedDriftSteps = 1,
): Promise<boolean> {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;

  for (let drift = -allowedDriftSteps; drift <= allowedDriftSteps; drift += 1) {
    const candidate = await generateTotpCode(base32Secret, epochSeconds + drift * 30);
    if (candidate === normalized) return true;
  }
  return false;
}
