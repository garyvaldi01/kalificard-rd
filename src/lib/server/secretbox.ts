import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Cifrado AEAD (AES-256-GCM) para el secreto TOTP en reposo.
 * - Clave DEDICADA (MFA_ENCRYPTION_KEY), distinta de SESSION_SECRET.
 * - Dev local: clave aleatoria persistida en private-data/.mfa-key (0600).
 * - AAD = userId: un blob robado de un usuario no sirve en otro.
 * - Formato versionado: v1:<ivHex>:<tagHex>:<ctHex>
 */
function loadMfaKey(): Buffer {
  const env = process.env.MFA_ENCRYPTION_KEY;
  if (env) {
    const buf = Buffer.from(env, 'base64').length === 32 ? Buffer.from(env, 'base64') : Buffer.from(env, 'hex').length === 32 ? Buffer.from(env, 'hex') : null;
    if (!buf) throw new Error('MFA_ENCRYPTION_KEY debe ser 32 bytes (base64 o hex)');
    return buf;
  }
  // Igual que SESSION_SECRET: sin clave efímera en producción (los secretos TOTP
  // quedarían indescifrables tras un deploy). Falla al primer uso, con mensaje claro.
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    throw new Error('MFA_ENCRYPTION_KEY es obligatoria en producción (32 bytes en base64 o hex). Genera una con `npm run gen-secrets`.');
  }
  if (process.env.NEXT_PHASE === 'phase-production-build') return crypto.randomBytes(32);
  const file = path.join(process.cwd(), 'private-data', '.mfa-key');
  try {
    if (fs.existsSync(file)) {
      const existing = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex');
      if (existing.length === 32) return existing;
    }
    const generated = crypto.randomBytes(32);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, generated.toString('hex'), { mode: 0o600 });
    console.warn('[KalificaRD] MFA_ENCRYPTION_KEY no definida: clave generada en private-data/.mfa-key (solo desarrollo).');
    return generated;
  } catch {
    return crypto.randomBytes(32);
  }
}

let cachedKey: Buffer | null = null;
function key(): Buffer {
  if (!cachedKey) cachedKey = loadMfaKey();
  return cachedKey;
}

export function encryptSecret(plain: string, aadUserId: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(aadUserId, 'utf8'));
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${ct.toString('hex')}`;
}

export function decryptSecret(blob: string | undefined | null, aadUserId: string): string | null {
  if (!blob?.startsWith('v1:')) return null;
  try {
    const [, ivHex, tagHex, ctHex] = blob.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(ivHex, 'hex'));
    decipher.setAAD(Buffer.from(aadUserId, 'utf8'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(ctHex, 'hex')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
