import { NextRequest, NextResponse } from 'next/server';
import { findUserByEmail, publicUser } from '@/lib/server/db';
import { verifyPassword, createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_SEC } from '@/lib/server/auth';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? '');
  const password = String(body?.password ?? '');
  const user = findUserByEmail(email);
  // Mismo mensaje genérico: no revelar si el correo existe.
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json({ error: 'Credenciales no válidas' }, { status: 401 });
  }
  const safe = publicUser(user);
  const res = NextResponse.json({ user: safe });
  res.cookies.set(SESSION_COOKIE, createSessionToken(safe), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
    // Secure en producción (HTTPS). KALIFICARD_ALLOW_HTTP_COOKIES=1 SOLO para humo local por HTTP.
    secure: process.env.NODE_ENV === 'production' && process.env.KALIFICARD_ALLOW_HTTP_COOKIES !== '1',
  });
  return res;
}
