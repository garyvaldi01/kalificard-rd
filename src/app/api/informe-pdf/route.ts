import { NextRequest, NextResponse } from 'next/server';
import { getExpedienteByCode, updateExpediente } from '@/lib/server/db';
import { appendAudit } from '@/lib/server/audit';
import { getSessionUser } from '@/lib/server/session';
import { canViewExpediente } from '@/lib/server/authz';
import { buildInformePdf } from '@/lib/server/pdf';

/**
 * PDF binario desde el snapshot del servidor.
 * Acceso: sesión autorizada O código exacto de 64 bits (enlace del titular),
 * misma regla que GET /api/expedientes?code=.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code') ?? '';
  if (!code) return NextResponse.json({ error: 'Falta el código del expediente' }, { status: 400 });
  const exp = await getExpedienteByCode(code);
  if (!exp) return NextResponse.json({ error: 'Expediente no encontrado' }, { status: 404 });
  const user = await getSessionUser(req);
  if (user && !canViewExpediente(user, exp)) {
    return NextResponse.json({ error: 'Sin permiso para ver este expediente' }, { status: 403 });
  }
  // Descarga auditada (hash-chain). No bloquea la entrega si falla el registro.
  try {
    await updateExpediente(exp.code, { audit: appendAudit(exp.audit, user?.email ?? 'enlace-con-codigo', 'Informe PDF descargado') });
  } catch { /* la descarga manda; queda log en servidor */ }
  const bytes = await buildInformePdf(exp);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="KalificaRD-${exp.code}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
