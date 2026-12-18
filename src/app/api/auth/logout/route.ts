import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, MFA_COOKIE } from '@/lib/server/auth';
import { getStoredSessionUser } from '@/lib/server/session';
import { updateUserFields, findUserById } from '@/lib/server/db';

/**
 * Logout con revocación total: incrementa sessionVersion en DB, invalidando
 * todas las sesiones del usuario en todos los dispositivos (MVP).
 */
export async function POST(req: NextRequest) {
  const stored = await getStoredSessionUser(req);
  let userId: string | null = stored?.id ?? null;
  if (!userId) {
    // Aunque la sesión ya no valide, intentamos revocar por el payload firmado si existe.
    try {
      const { verifyTokenPayload } = await import('@/lib/server/auth');
      const payload = verifyTokenPayload(req.cookies.get(SESSION_COOKIE)?.value, 'session');
      userId = payload?.user.id ?? null;
    } catch { /* sin payload */ }
  }
  if (userId) {
    const current = await findUserById(userId);
    if (current) await updateUserFields(userId, { sessionVersion: (current.sessionVersion ?? 0) + 1 });
  }
  const res = NextResponse.json({ ok: true });
  const secure = process.env.NODE_ENV === 'production' && process.env.KALIFICARD_ALLOW_HTTP_COOKIES !== '1';
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0, secure });
  res.cookies.set(MFA_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0, secure });
  return res;
}
