import { NextRequest, NextResponse } from 'next/server';
import { getMfaUser } from '@/lib/server/session';
import { publicUser, updateUserFields } from '@/lib/server/db';
import { totpMatchedStep } from '@/lib/server/totp';
import { decryptSecret } from '@/lib/server/secretbox';
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_SEC, MFA_COOKIE } from '@/lib/server/auth';
import { checkLimit, clientIp } from '@/lib/server/ratelimit';

const MAX_MFA_FAILS = 5;

/**
 * Segundo factor: cookie kc_mfa (5 min) + código TOTP.
 * Anti-replay: se persiste el último paso aceptado (mfaLastStep) y se exige step mayor.
 * Tras 5 fallos se destruye el desafío (la cookie se limpia y hay que reidentificarse).
 */
export async function POST(req: NextRequest) {
  const user = await getMfaUser(req);
  if (!user) return NextResponse.json({ error: 'Sesión MFA expirada o ausente. Vuelve a iniciar sesión.' }, { status: 401 });
  const limit = checkLimit(`mfa:${clientIp(req)}:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ error: 'Demasiados intentos de código.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } });
  const body = await req.json().catch(() => null);
  const secret = decryptSecret(user.mfaSecretBase32, user.id);
  const step = secret && user.mfaEnabled ? totpMatchedStep(secret, String(body?.code ?? '')) : null;
  const valid = step !== null && step > (user.mfaLastStep ?? -1);
  if (!valid) {
    const fails = (user.mfaFailCount ?? 0) + 1;
    if (fails >= MAX_MFA_FAILS) {
      await updateUserFields(user.id, { mfaFailCount: 0 });
      const res = NextResponse.json({ error: 'Código no válido. Desafío destruido: inicia sesión de nuevo.' }, { status: 401 });
      res.cookies.set(MFA_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
      return res;
    }
    await updateUserFields(user.id, { mfaFailCount: fails });
    return NextResponse.json({ error: 'Código no válido' }, { status: 401 });
  }
  await updateUserFields(user.id, { mfaLastStep: step as number, mfaFailCount: 0 });
  const safe = publicUser(user);
  const res = NextResponse.json({ user: safe });
  res.cookies.set(SESSION_COOKIE, createSessionToken(safe, user.sessionVersion ?? 0), {
    httpOnly: true, sameSite: 'lax', path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
    secure: process.env.NODE_ENV === 'production' && process.env.KALIFICARD_ALLOW_HTTP_COOKIES !== '1',
  });
  res.cookies.set(MFA_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}
