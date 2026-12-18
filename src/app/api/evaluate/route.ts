import { NextRequest, NextResponse } from 'next/server';
import { evaluate, convertCurrency } from '@/lib/financial/engine';

/**
 * Recálculo AUTORITATIVO en servidor: el cliente nunca es la fuente del número.
 * Misma función pura que usa el simulador; aquí se re-ejecuta y se valida.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body?.income || !body?.scenario) {
    return NextResponse.json({ error: 'Faltan income/scenario' }, { status: 400 });
  }
  try {
    // FX opcional: solo con traza completa; nunca se inventa una tasa.
    let fxTrace = null;
    if (body.fx && body.fx.amount > 0) {
      fxTrace = convertCurrency(body.fx).trace;
      body.income.grossMonthlyBase = convertCurrency(body.fx).convertedAmount;
    }
    const result = evaluate(
      {
        income: body.income,
        monthlyObligations: Number(body.monthlyObligations) || 0,
        capitalAvailable: Number(body.capitalAvailable) || 0,
        reserveToRetain: Number(body.reserveToRetain) || 0,
        consentGiven: Boolean(body.consentGiven),
      },
      body.scenario,
    );
    return NextResponse.json({ result, fxTrace, engineVersion: 'kalificard-engine/0.1.0', computedAt: new Date().toISOString() });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error de cálculo' }, { status: 422 });
  }
}

export async function GET() {
  return NextResponse.json({ ok: true, service: 'kalificard-evaluate', engineVersion: 'kalificard-engine/0.1.0' });
}
