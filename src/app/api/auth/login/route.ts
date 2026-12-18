import { NextRequest, NextResponse } from 'next/server';
import { findUserByEmail, publicUser } from '@/lib/server/db';
import { verifyPassword, createSessionToken, createMfaToken, SESSION_COOKIE, SESSION_MAX_AGE_SEC, MFA_COOKIE, MFA_MAX_AGE_SEC } from '@/lib/server/auth';
import { checkLimit, clientIp } from '@/lib/server/ratelimit';

function secureCookie(): boolean {
  // Secure en producción (HTTPS). KALIFICARD_ALLOW_HTTP_COOKIES=1 SOLO para humo local por HTTP.
  return process.env.NODE_ENV === 'production' && process.env.KALIFICARD_ALLOW_HTTP_COOKIES !== '1';
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? '');
  const password = String(body?.password ?? '');
  // Rate-limit por IP+correo: frena fuerza bruta sin revelar si la cuenta existe.
  const limit = checkLimit(`login:${clientIp(req)}:${email.toLowerCase()}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } });
  }
  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json({ error: 'Credenciales no válidas' }, { status: 401 });
  }
  const safe = publicUser(user);
  const version = user.sessionVersion ?? 0;
  if (user.mfaEnabled) {
    const res = NextResponse.json({ mfaRequired: true });
    res.cookies.set(MFA_COOKIE, createMfaToken(safe, version), {
      httpOnly: true, sameSite: 'lax', path: '/', maxAge: MFA_MAX_AGE_SEC, secure: secureCookie(),
    });
    return res;
  }
  const res = NextResponse.json({ user: safe });
  res.cookies.set(SESSION_COOKIE, createSessionToken(safe, version), {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: SESSION_MAX_AGE_SEC, secure: secureCookie(),
  });
  return res;
}
