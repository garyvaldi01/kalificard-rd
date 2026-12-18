import { NextRequest, NextResponse } from 'next/server';
import { getStoredSessionUser } from '@/lib/server/session';
import { updateUserFields } from '@/lib/server/db';
import { verifyPassword } from '@/lib/server/auth';

/** Desactivar MFA exige re-autenticar con la contraseña. */
export async function POST(req: NextRequest) {
  const user = await getStoredSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Sesión requerida' }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!verifyPassword(String(body?.password ?? ''), user.passwordHash)) {
    return NextResponse.json({ error: 'Contraseña no válida' }, { status: 401 });
  }
  await updateUserFields(user.id, { mfaEnabled: false, mfaSecretBase32: undefined });
  return NextResponse.json({ ok: true, mfaEnabled: false });
}
