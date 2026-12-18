import { NextRequest, NextResponse } from 'next/server';
import { getStoredSessionUser } from '@/lib/server/session';
import { updateUserFields } from '@/lib/server/db';
import { totpMatchedStep } from '@/lib/server/totp';
import { decryptSecret } from '@/lib/server/secretbox';

/** Alta MFA paso 2: activa solo si el código verifica contra el secreto descifrado y no es replay. */
export async function POST(req: NextRequest) {
  const user = await getStoredSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Sesión requerida' }, { status: 401 });
  const secret = decryptSecret(user.mfaSecretBase32, user.id);
  if (!secret) return NextResponse.json({ error: 'Inicia el alta MFA primero (setup)' }, { status: 422 });
  const body = await req.json().catch(() => null);
  const step = totpMatchedStep(secret, String(body?.code ?? ''));
  if (step === null || step <= (user.mfaLastStep ?? -1)) {
    return NextResponse.json({ error: 'Código no válido' }, { status: 401 });
  }
  await updateUserFields(user.id, { mfaEnabled: true, mfaLastStep: step, mfaFailCount: 0 });
  return NextResponse.json({ ok: true, mfaEnabled: true });
}
