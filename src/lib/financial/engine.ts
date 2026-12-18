/**
 * Motor financiero DETERMINISTA de KalificaRD (Fase 2).
 * Fórmulas financieras estándar. Sin IA, sin tasas bancarias, sin FX inventado.
 * Ver FINANCIAL_ENGINE.md para definiciones y casos límite.
 */
import type { CurrencyCode, FinancialInput, FinancialResult, FxConversion, FxResult, ScenarioAssumptions } from './types';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function assertFiniteNonNegative(name: string, v: number): void {
  if (!Number.isFinite(v) || v < 0) throw new RangeError(`${name} debe ser un número finito >= 0`);
}

/** Cuota mensual — sistema francés de amortización: A = P·r / (1 − (1+r)^−n). */
export function monthlyPayment(principal: number, annualRatePct: number, termYears: number): number {
  assertFiniteNonNegative('principal', principal);
  assertFiniteNonNegative('annualRatePct', annualRatePct);
  if (!Number.isFinite(termYears) || termYears <= 0) throw new RangeError('termYears debe ser > 0');
  const n = Math.round(termYears * 12);
  if (n <= 0) throw new RangeError('plazo en meses debe ser > 0');
  if (principal === 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return round2(principal / n);
  return round2((principal * r) / (1 - Math.pow(1 + r, -n)));
}

/** Inversa: monto financiable dado un pago mensual asequible. P = A·(1−(1+r)^−n)/r */
export function maxLoanFromMonthlyPayment(monthlyBudget: number, annualRatePct: number, termYears: number): number {
  assertFiniteNonNegative('monthlyBudget', monthlyBudget);
  assertFiniteNonNegative('annualRatePct', annualRatePct);
  if (!Number.isFinite(termYears) || termYears <= 0) throw new RangeError('termYears debe ser > 0');
  const n = Math.round(termYears * 12);
  const r = annualRatePct / 100 / 12;
  if (r === 0) return round2(monthlyBudget * n);
  return round2((monthlyBudget * (1 - Math.pow(1 + r, -n))) / r);
}

/** Conversión FX SIEMPRE trazable. rate = unidades destino por 1 unidad origen. */
export function convertCurrency(fx: FxConversion): FxResult {
  assertFiniteNonNegative('amount', fx.amount);
  if (!Number.isFinite(fx.rate) || fx.rate <= 0) throw new RangeError('rate FX debe ser > 0; no se aceptan tasas inventadas');
  if (!fx.source?.trim()) throw new RangeError('fuente FX requerida');
  if (!fx.consultedAt?.trim()) throw new RangeError('fecha de consulta FX requerida');
  const norm = (c: CurrencyCode) => c.trim().toUpperCase();
  const trace: FxConversion = { ...fx, fromCurrency: norm(fx.fromCurrency), toCurrency: norm(fx.toCurrency) };
  const convertedAmount = trace.fromCurrency === trace.toCurrency ? round2(fx.amount) : round2(fx.amount * fx.rate);
  return { convertedAmount, trace };
}

/** Costos de adquisición configurables; null = no se estima (no se inventa %). */
export function acquisitionCosts(
  price: number,
  a: Pick<ScenarioAssumptions, 'closingCostsPct' | 'closingCostsFixed' | 'transferTaxPct'>,
): number {
  assertFiniteNonNegative('price', price);
  let total = 0;
  if (a.closingCostsPct != null) { assertFiniteNonNegative('closingCostsPct', a.closingCostsPct); total += (price * a.closingCostsPct) / 100; }
  if (a.transferTaxPct != null) { assertFiniteNonNegative('transferTaxPct', a.transferTaxPct); total += (price * a.transferTaxPct) / 100; }
  if (a.closingCostsFixed != null) { assertFiniteNonNegative('closingCostsFixed', a.closingCostsFixed); total += a.closingCostsFixed; }
  return round2(total);
}

export function evaluate(input: FinancialInput, scenario?: ScenarioAssumptions): FinancialResult {
  const warnings: string[] = [];
  if (!input.consentGiven) warnings.push('Sin consentimiento informado: los resultados son solo borrador local y no deben persistirse.');
  const gross = input.income.grossMonthlyBase;
  const additional = input.income.additionalMonthly ?? 0;
  assertFiniteNonNegative('grossMonthlyBase', gross);
  assertFiniteNonNegative('additionalMonthly', additional);
  assertFiniteNonNegative('monthlyObligations', input.monthlyObligations);
  assertFiniteNonNegative('capitalAvailable', input.capitalAvailable);
  const reserve = input.reserveToRetain ?? 0;
  assertFiniteNonNegative('reserveToRetain', reserve);
  if (reserve > input.capitalAvailable) warnings.push('La reserva a conservar supera el capital disponible: capital usable = 0.');

  const totalIncome = round2(gross + additional);
  const net = input.income.netMonthlyBase != null ? round2(input.income.netMonthlyBase) : null;

  let dti: number | null = null;
  let dtiFlag: FinancialResult['dtiFlag'] = 'ok';
  if (totalIncome <= 0) { dtiFlag = 'insufficient-income'; warnings.push('Ingreso total = 0: la relación deuda-ingreso no es calculable (información insuficiente).'); }
  else dti = round2((input.monthlyObligations / totalIncome) * 100);

  const usableCapital = Math.max(0, round2(input.capitalAvailable - reserve));

  let cashPurchaseCapacity: number | null = null;
  let financed: FinancialResult['financed'] = null;

  if (scenario) {
    assertFiniteNonNegative('propertyPrice', scenario.propertyPrice);
    assertFiniteNonNegative('downPayment', scenario.downPayment);
    if (scenario.downPayment > scenario.propertyPrice) throw new RangeError('downPayment no puede superar el precio');
    const costs = acquisitionCosts(scenario.propertyPrice, scenario);
    cashPurchaseCapacity = round2(Math.max(0, usableCapital - costs));
    const loanAmount = round2(scenario.propertyPrice - scenario.downPayment);
    const payment = loanAmount === 0 ? 0 : monthlyPayment(loanAmount, scenario.annualRatePct, scenario.termYears);
    financed = {
      loanAmount,
      monthlyPayment: payment,
      downPaymentPct: scenario.propertyPrice === 0 ? 0 : round2((scenario.downPayment / scenario.propertyPrice) * 100),
      closingAndTaxes: costs,
      totalAcquisitionCost: round2(scenario.downPayment + costs),
    };
    if (scenario.downPayment + costs > usableCapital) warnings.push('Inicial + costos del escenario superan el capital usable declarado.');
  }

  return {
    grossMonthlyIncome: round2(gross),
    netMonthlyIncome: net,
    totalMonthlyIncome: totalIncome,
    monthlyObligations: round2(input.monthlyObligations),
    dti, dtiFlag,
    capitalAvailable: round2(input.capitalAvailable),
    usableCapital,
    cashPurchaseCapacity,
    financed,
    warnings,
  };
}
