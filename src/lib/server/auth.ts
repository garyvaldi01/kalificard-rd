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
  if (process.env.SESSION_SECRET) {
    if (process.env.SESSION_SECRET.length < 32) {
      console.warn('[KalificaRD] SESSION_SECRET corto (<32 caracteres): usa al menos 32 bytes aleatorios.');
    }
    return process.env.SESSION_SECRET;
  }
  // En producción NO hay fallback a archivo: un secreto efímero invalidaría sesiones
  // en cada deploy y sería distinto por instancia. Falla al arrancar, no en silencio.
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    throw new Error('SESSION_SECRET es obligatorio en producción (32+ bytes aleatorios). Genera uno con `npm run gen-secrets`.');
  }
  // Durante `next build` no se emiten tokens: secreto efímero, sin escribir archivos.
  if (process.env.NEXT_PHASE === 'phase-production-build') return crypto.randomBytes(48).toString('hex');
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
  /** Versión de autorización del usuario en DB: al incrementarla se revocan todas las sesiones. */
  v: number;
  purpose: 'session' | 'mfa';
}

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

function sign(data: string): string {
  return crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
}

export const MFA_COOKIE = 'kc_mfa';
export const MFA_MAX_AGE_SEC = 5 * 60;

function createToken(user: SessionUser, version: number, purpose: SessionPayload['purpose'], ttlSec: number): string {
  const payload: SessionPayload = { user, v: version, purpose, exp: Date.now() + ttlSec * 1000 };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function createSessionToken(user: SessionUser, version = 0): string {
  return createToken(user, version, 'session', SESSION_MAX_AGE_SEC);
}

/** Token corto (5 min) solo para completar el segundo factor tras la contraseña. */
export function createMfaToken(user: SessionUser, version = 0): string {
  return createToken(user, version, 'mfa', MFA_MAX_AGE_SEC);
}

export function verifyTokenPayload(token: string | undefined | null, purpose: SessionPayload['purpose']): SessionPayload | null {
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
    if ((payload.purpose ?? 'session') !== purpose) return null;
    return payload;
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string | undefined | null): SessionUser | null {
  return verifyTokenPayload(token, 'session')?.user ?? null;
}

export function verifyMfaToken(token: string | undefined | null): SessionPayload | null {
  return verifyTokenPayload(token, 'mfa');
}
