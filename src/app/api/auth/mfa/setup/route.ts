import { NextRequest, NextResponse } from 'next/server';
import { getStoredSessionUser } from '@/lib/server/session';
import { updateUserFields, publicUser } from '@/lib/server/db';
import { generateTotpSecret, otpauthUrl } from '@/lib/server/totp';
import { encryptSecret } from '@/lib/server/secretbox';

/** Alta MFA paso 1: genera secreto, lo guarda CIFRADO AEAD (AAD=userId) y devuelve el claro SOLO en esta respuesta. */
export async function POST(req: NextRequest) {
  const user = await getStoredSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Sesión requerida' }, { status: 401 });
  const secret = generateTotpSecret();
  await updateUserFields(user.id, { mfaSecretBase32: encryptSecret(secret, user.id), mfaEnabled: false, mfaLastStep: -1, mfaFailCount: 0 });
  return NextResponse.json({ secretBase32: secret, otpauthUrl: otpauthUrl(secret, user.email), user: publicUser(user) });
}
