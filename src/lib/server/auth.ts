import crypto from 'node:crypto';
import type { SessionUser } from '../types';

/**
 * Autenticación servidor (Fase 7, sin dependencias pagas):
 * - Contraseñas: scrypt con salt aleatorio por usuario (formato salt:hash hex).
 * - Sesión: token opaco firmado HMAC-SHA256 en cookie httpOnly (ver rutas).
 * - MFA: pendiente de proveedor en producción (ARCHITECTURE ADR-003) — no se simula.
 */

/**
 * Secreto HMAC: SESSION_SECRET si existe. Si no (dev local), se genera uno
 * aleatorio persistido en private-data/.session-secret (0600, gitignored).
 * NUNCA un fallback conocido: un secreto público invalida todas las sesiones.
 */
function loadSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  try {
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const file = path.join(process.cwd(), 'private-data', '.session-secret');
    if (fs.existsSync(file)) {
      const existing = fs.readFileSync(file, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(48).toString('hex');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, generated, { mode: 0o600 });
    console.warn('[KalificaRD] SESSION_SECRET no definido: secreto de sesión generado en private-data/.session-secret (solo desarrollo).');
    return generated;
  } catch {
    // Último recurso (filesystem no escribible): secreto efímero por proceso.
    return crypto.randomBytes(48).toString('hex');
  }
}
const SECRET = loadSecret();
export const SESSION_COOKIE = 'kc_session';
export const SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(candidate, expected);
}

interface SessionPayload {
  user: SessionUser;
  exp: number;
}

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

function sign(data: string): string {
  return crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
}

export function createSessionToken(user: SessionUser): string {
  const payload: SessionPayload = { user, exp: Date.now() + SESSION_MAX_AGE_SEC * 1000 };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.exp || payload.exp < Date.now() || !payload.user?.id) return null;
    return payload.user;
  } catch {
    return null;
  }
}
