import { NextRequest, NextResponse } from 'next/server';
import type { Expediente } from '@/lib/types';
import { loadDb, insertExpediente, getExpedienteByCode, updateExpediente, newExpedienteCode } from '@/lib/server/db';
import { verifySessionToken, SESSION_COOKIE } from '@/lib/server/auth';
import { canViewExpediente, canChangeStatus, filterVisible, orgForCreation } from '@/lib/server/authz';
import { evaluate } from '@/lib/financial/engine';

function sessionUser(req: NextRequest) {
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
}

/** Defensa CSRF básica: si el navegador envía Origin, debe coincidir con el host. */
function originOk(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.get('host'); } catch { return false; }
}

/**
 * El snapshot lo recalcula el SERVIDOR desde los datos del expediente.
 * Nunca se acepta resultSnapshot del cliente (mass-assignment): si el
 * cliente manipula cifras, el servidor las reemplaza por el motor puro.
 */
function recomputeSnapshot(data: Expediente['data']): unknown {
  try {
    const num = (s?: string) => Number(s) || 0;
    return evaluate(
      {
        income: { grossMonthlyBase: num(data.grossMonthly), netMonthlyBase: data.netMonthly ? num(data.netMonthly) : null, additionalMonthly: num(data.additionalMonthly), currency: data.incomeCurrency },
        monthlyObligations: num(data.monthlyObligations),
        capitalAvailable: num(data.capitalAvailable),
        reserveToRetain: num(data.reserveToRetain),
        consentGiven: Boolean(data.consentData),
      },
      data.propertyPrice ? {
        propertyPrice: num(data.propertyPrice), downPayment: num(data.downPayment),
        annualRatePct: num(data.annualRatePct) || 0, termYears: Math.max(1, num(data.termYears) || 20), currency: data.incomeCurrency,
      } : undefined,
    );
  } catch {
    return null;
  }
}

/** Lista: requiere sesión; el servidor filtra por rol/organización (nunca el cliente). */
export async function GET(req: NextRequest) {
  const user = sessionUser(req);
  const code = req.nextUrl.searchParams.get('code');
  if (code) {
    const exp = getExpedienteByCode(code);
    if (!exp) return NextResponse.json({ error: 'Expediente no encontrado' }, { status: 404 });
    // Con sesión: debe poder verlo. Sin sesión: solo quien conoce el código exacto
    // (enlace directo a su informe). Limitación MVP documentada en SECURITY.md.
    if (user && !canViewExpediente(user, exp)) {
      return NextResponse.json({ error: 'Sin permiso para ver este expediente' }, { status: 403 });
    }
    return NextResponse.json({ expediente: exp });
  }
  if (!user) return NextResponse.json({ error: 'Sesión requerida' }, { status: 401 });
  return NextResponse.json({ expedientes: filterVisible(user, loadDb().expedientes) });
}

/** Creación: pública (wizard del comprador) o con sesión (panel). Consentimiento obligatorio. */
export async function POST(req: NextRequest) {
  if (!originOk(req)) return NextResponse.json({ error: 'Origin no permitido' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const data = body?.data;
  if (!data?.fullName || !data?.email || !data?.consentData) {
    return NextResponse.json({ error: 'Faltan nombre, correo o consentimiento de tratamiento de datos (Ley 172-13)' }, { status: 422 });
  }
  const user = sessionUser(req);
  const now = new Date().toISOString();
  let code = newExpedienteCode();
  while (getExpedienteByCode(code)) code = newExpedienteCode();
  const exp: Expediente = {
    id: crypto.randomUUID(),
    code,
    orgId: orgForCreation(user, typeof body.orgId === 'string' ? body.orgId : undefined),
    createdAt: now,
    updatedAt: now,
    status: 'COMPLETADO',
    data,
    resultSnapshot: recomputeSnapshot(data), // servidor manda; se ignora el del cliente
    audit: [{
      at: now,
      actor: user?.email ?? data.email,
      action: `Expediente creado (origen: ${user ? 'panel con sesión' : 'precalificación pública'}). Consentimiento de tratamiento registrado.`,
    }],
  };
  insertExpediente(exp);
  return NextResponse.json({ expediente: exp }, { status: 201 });
}

/** Cambio de estado: sesión + rol autorizado + misma organización (auditoría server-side). */
export async function PATCH(req: NextRequest) {
  if (!originOk(req)) return NextResponse.json({ error: 'Origin no permitido' }, { status: 403 });
  const user = sessionUser(req);
  if (!user) return NextResponse.json({ error: 'Sesión requerida' }, { status: 401 });
  if (!canChangeStatus(user)) return NextResponse.json({ error: 'Tu rol no puede cambiar estados de expedientes' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const code = String(body?.code ?? '');
  const status = body?.status;
  if (!['BORRADOR', 'EN_REVISION', 'COMPLETADO'].includes(status)) {
    return NextResponse.json({ error: 'Estado no válido' }, { status: 422 });
  }
  const current = getExpedienteByCode(code);
  if (!current) return NextResponse.json({ error: 'Expediente no encontrado' }, { status: 404 });
  if (!canViewExpediente(user, current)) return NextResponse.json({ error: 'Sin permiso sobre este expediente' }, { status: 403 });
  const updated = updateExpediente(code, {
    status,
    audit: [...current.audit, { at: new Date().toISOString(), actor: user.email, action: `Estado cambiado a ${status}` }],
  });
  return NextResponse.json({ expediente: updated });
}
