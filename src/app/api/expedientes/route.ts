import { NextRequest, NextResponse } from 'next/server';
import type { Expediente } from '@/lib/types';
import { listExpedientes, insertExpediente, getExpedienteByCode, updateExpediente, newExpedienteCode } from '@/lib/server/db';
import { getSessionUser } from '@/lib/server/session';
import { canViewExpediente, canChangeStatus, filterVisible, orgForCreation } from '@/lib/server/authz';
import { evaluate } from '@/lib/financial/engine';
import { appendAudit, CONSENT_TEXT_VERSION } from '@/lib/server/audit';
import { checkLimit, clientIp } from '@/lib/server/ratelimit';

/** Defensa CSRF básica: si el navegador envía Origin, debe coincidir con el host. */
function originOk(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.get('host'); } catch { return false; }
}

/**
 * El snapshot lo recalcula el SERVIDOR desde los datos del expediente.
 * Nunca se acepta resultSnapshot del cliente (mass-assignment).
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

/** Lista: requiere sesión; el servidor filtra por rol/organización. Con ?code=, detalle. */
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  const code = req.nextUrl.searchParams.get('code');
  if (code) {
    const exp = await getExpedienteByCode(code);
    if (!exp) return NextResponse.json({ error: 'Expediente no encontrado' }, { status: 404 });
    if (user && !canViewExpediente(user, exp)) {
      return NextResponse.json({ error: 'Sin permiso para ver este expediente' }, { status: 403 });
    }
    return NextResponse.json({ expediente: exp });
  }
  if (!user) return NextResponse.json({ error: 'Sesión requerida' }, { status: 401 });
  return NextResponse.json({ expedientes: filterVisible(user, await listExpedientes()) });
}

/** Creación: pública (wizard) o con sesión. Consentimiento obligatorio y registrado. */
export async function POST(req: NextRequest) {
  if (!originOk(req)) return NextResponse.json({ error: 'Origin no permitido' }, { status: 403 });
  const limit = checkLimit(`exp-create:${clientIp(req)}`, 30, 60 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ error: 'Demasiadas creaciones. Intenta más tarde.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } });
  const body = await req.json().catch(() => null);
  const data = body?.data;
  if (!data?.fullName || !data?.email || !data?.consentData) {
    return NextResponse.json({ error: 'Faltan nombre, correo o consentimiento de tratamiento de datos (Ley 172-13)' }, { status: 422 });
  }
  const user = await getSessionUser(req);
  const now = new Date().toISOString();
  let code = newExpedienteCode();
  while (await getExpedienteByCode(code)) code = newExpedienteCode();
  const actor = user?.email ?? data.email;
  const exp: Expediente = {
    id: crypto.randomUUID(),
    code,
    orgId: orgForCreation(user, typeof body.orgId === 'string' ? body.orgId : undefined),
    createdAt: now,
    updatedAt: now,
    status: 'COMPLETADO',
    data,
    resultSnapshot: recomputeSnapshot(data),
    consentRecord: {
      at: now,
      textVersion: CONSENT_TEXT_VERSION,
      channel: user ? 'panel' : 'web-wizard',
      shareConsent: Boolean(data.consentCredit),
    },
    audit: appendAudit([], actor, `Expediente creado (origen: ${user ? 'panel con sesión' : 'precalificación pública'}). Consentimiento ${CONSENT_TEXT_VERSION} registrado.`),
  };
  await insertExpediente(exp);
  return NextResponse.json({ expediente: exp }, { status: 201 });
}

/** Cambio de estado: sesión + rol autorizado + misma organización, con auditoría hash-chain. */
export async function PATCH(req: NextRequest) {
  if (!originOk(req)) return NextResponse.json({ error: 'Origin no permitido' }, { status: 403 });
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: 'Sesión requerida' }, { status: 401 });
  if (!canChangeStatus(user)) return NextResponse.json({ error: 'Tu rol no puede cambiar estados de expedientes' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const code = String(body?.code ?? '');
  const status = body?.status;
  if (!['BORRADOR', 'EN_REVISION', 'COMPLETADO'].includes(status)) {
    return NextResponse.json({ error: 'Estado no válido' }, { status: 422 });
  }
  const current = await getExpedienteByCode(code);
  if (!current) return NextResponse.json({ error: 'Expediente no encontrado' }, { status: 404 });
  if (!canViewExpediente(user, current)) return NextResponse.json({ error: 'Sin permiso sobre este expediente' }, { status: 403 });
  const updated = await updateExpediente(code, {
    status,
    audit: appendAudit(current.audit, user.email, `Estado cambiado a ${status}`),
  });
  return NextResponse.json({ expediente: updated });
}
