import type { NextRequest } from 'next/server';
import { verifyTokenPayload, SESSION_COOKIE, MFA_COOKIE } from './auth';
import { findUserById, publicUser, type StoredUser } from './db';
import type { SessionUser } from '../types';

/**
 * Usuario de sesión AUTORITATIVO: verifica firma+expiración+propósito y
 * contrasta la versión contra la DB. Al incrementar sessionVersion en DB
 * (logout, cambio de rol/clave) todas las sesiones previas quedan revocadas,
 * y el rol/org devueltos son los actuales de la DB, no los del token.
 */
export async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  const payload = verifyTokenPayload(req.cookies.get(SESSION_COOKIE)?.value, 'session');
  if (!payload) return null;
  const stored = await findUserById(payload.user.id);
  if (!stored) return null;
  if ((stored.sessionVersion ?? 0) !== (payload.v ?? 0)) return null;
  return publicUser(stored);
}

export async function getStoredSessionUser(req: NextRequest): Promise<StoredUser | null> {
  const payload = verifyTokenPayload(req.cookies.get(SESSION_COOKIE)?.value, 'session');
  if (!payload) return null;
  const stored = await findUserById(payload.user.id);
  if (!stored || (stored.sessionVersion ?? 0) !== (payload.v ?? 0)) return null;
  return stored;
}

export async function getMfaUser(req: NextRequest): Promise<StoredUser | null> {
  const payload = verifyTokenPayload(req.cookies.get(MFA_COOKIE)?.value, 'mfa');
  if (!payload) return null;
  const stored = await findUserById(payload.user.id);
  if (!stored || (stored.sessionVersion ?? 0) !== (payload.v ?? 0)) return null;
  return stored;
}
