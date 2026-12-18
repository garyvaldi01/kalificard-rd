import crypto from 'node:crypto';

/**
 * TOTP RFC 6238 / HOTP RFC 4226 puro (sin dependencias).
 * Secreto en base32. Ventana de aceptación ±1 paso (30 s). El código es de
 * un solo uso por ventana en la práctica del login (el paso avanza).
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

function hotp(secretBase32: string, counter: number, digits = 6): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = ((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
}

export function totpCode(secretBase32: string, atMs = Date.now(), digits = 6): string {
  return hotp(secretBase32, Math.floor(atMs / 30000), digits);
}

/**
 * Devuelve el paso (counter) que coincide, o null. Permite anti-replay:
 * el verificador persiste el último paso aceptado y exige step > último.
 */
export function totpMatchedStep(secretBase32: string, code: string, atMs = Date.now()): number | null {
  const normalized = String(code).replace(/[\s-]/g, '');
  if (!/^\d{6}$/.test(normalized)) return null;
  const counter = Math.floor(atMs / 30000);
  for (const delta of [0, -1, 1]) {
    if (hotp(secretBase32, counter + delta) === normalized) return counter + delta;
  }
  return null;
}

/** Acepta el paso actual y ±1. Rechaza códigos no numéricos o de longitud incorrecta. */
export function verifyTotp(secretBase32: string, code: string, atMs = Date.now()): boolean {
  return totpMatchedStep(secretBase32, code, atMs) !== null;
}

export function otpauthUrl(secretBase32: string, accountEmail: string, issuer = 'KalificaRD'): string {
  const label = encodeURIComponent(`${issuer}:${accountEmail}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
}
