import { describe, it, expect } from 'vitest';
import { monthlyPayment, maxLoanFromMonthlyPayment, convertCurrency, evaluate } from '../src/lib/financial/engine';
import { baseDocumentChecklist, preliminaryBankCheck } from '../src/lib/financial/profiles';

describe('cuota hipotecaria (amortización francesa)', () => {
  it('caso conocido: 1,000,000 al 10% anual, 20 años → cuota ≈ 9,650.22', () => {
    expect(monthlyPayment(1_000_000, 10, 20)).toBeCloseTo(9650.22, 1);
  });
  it('tasa 0% divide lineal', () => {
    expect(monthlyPayment(120_000, 0, 10)).toBe(1000);
  });
  it('principal 0 → 0', () => {
    expect(monthlyPayment(0, 12, 30)).toBe(0);
  });
  it('rechaza plazo 0 y negativos', () => {
    expect(() => monthlyPayment(1000, 10, 0)).toThrow(RangeError);
    expect(() => monthlyPayment(-5, 10, 20)).toThrow(RangeError);
  });
  it('inversa: el préstamo máximo genera una cuota ≈ presupuesto', () => {
    const p = maxLoanFromMonthlyPayment(9650.22, 10, 20);
    expect(monthlyPayment(p, 10, 20)).toBeCloseTo(9650.22, 0);
  });
});

describe('FX trazable', () => {
  it('convierte y conserva la traza', () => {
    const r = convertCurrency({ fromCurrency: 'usd', toCurrency: 'DOP', amount: 100, rate: 60, source: 'TEST-FIXTURE (no es tasa real)', consultedAt: '2026-12-18' });
    expect(r.convertedAmount).toBe(6000);
    expect(r.trace.fromCurrency).toBe('USD');
    expect(r.trace.source).toContain('TEST-FIXTURE');
  });
  it('rechaza tasa 0 / fuente vacía (nada inventado)', () => {
    expect(() => convertCurrency({ fromCurrency: 'USD', toCurrency: 'DOP', amount: 1, rate: 0, source: 'x', consultedAt: '2026-12-18' })).toThrow();
    expect(() => convertCurrency({ fromCurrency: 'USD', toCurrency: 'DOP', amount: 1, rate: 60, source: '', consultedAt: '2026-12-18' })).toThrow();
  });
});

describe('evaluación completa — perfiles ficticios', () => {
  const base = { monthlyObligations: 15000, capitalAvailable: 2_000_000, consentGiven: true };
  it('dominicano empleado: DTI y escenario', () => {
    const r = evaluate({ ...base, income: { grossMonthlyBase: 120_000, netMonthlyBase: 100_000, additionalMonthly: 0, currency: 'DOP' } },
      { propertyPrice: 8_000_000, downPayment: 2_000_000, annualRatePct: 10, termYears: 20, currency: 'DOP' });
    expect(r.dti).toBe(12.5);
    expect(r.financed?.loanAmount).toBe(6_000_000);
    expect(r.financed?.monthlyPayment).toBeCloseTo(57_901.33, 0);
    expect(r.warnings).toHaveLength(0);
  });
  it('ingreso 0 → DTI null + insufficient (no 0% falso)', () => {
    const r = evaluate({ ...base, income: { grossMonthlyBase: 0, additionalMonthly: 0, currency: 'DOP' } });
    expect(r.dti).toBeNull();
    expect(r.dtiFlag).toBe('insufficient-income');
  });
  it('sin consentimiento → advertencia de borrador', () => {
    const r = evaluate({ ...base, consentGiven: false, income: { grossMonthlyBase: 50000, additionalMonthly: 0, currency: 'DOP' } });
    expect(r.warnings.join(' ')).toMatch(/consentimiento/i);
  });
  it('comprador de contado: capacidad tras reserva y costos configurables', () => {
    const r = evaluate({ income: { grossMonthlyBase: 0, additionalMonthly: 0, currency: 'USD' }, monthlyObligations: 0, capitalAvailable: 300_000, reserveToRetain: 50_000, consentGiven: true },
      { propertyPrice: 240_000, downPayment: 240_000, annualRatePct: 0, termYears: 1, closingCostsFixed: 3_000, currency: 'USD' });
    expect(r.usableCapital).toBe(250_000);
    expect(r.cashPurchaseCapacity).toBe(247_000);
    expect(r.financed?.monthlyPayment).toBe(0);
  });
});

describe('matriz documental por perfil', () => {
  it('empleado en RD pide carta de trabajo y nómina', () => {
    const codes = baseDocumentChecklist({ residency: 'DO_RESIDENT', activity: 'EMPLOYEE', modality: 'financed' }).map(d => d.code);
    expect(codes).toContain('EMP_WORK_LETTER');
    expect(codes).toContain('INC_PAYSLIPS');
  });
  it('contado no pide relación de obligaciones como obligatoria', () => {
    const docs = baseDocumentChecklist({ residency: 'FOREIGN_NON_RESIDENT', activity: 'OWN_RESOURCES', modality: 'cash' });
    expect(docs.find(d => d.code === 'FIN_OBLIGATIONS')?.required).toBe(false);
    expect(docs.find(d => d.code === 'ID_PASSPORT')?.required).toBe(true);
  });
  it('pensionado pide certificación de pensión, no carta de trabajo', () => {
    const codes = baseDocumentChecklist({ residency: 'DO_US', activity: 'PENSIONER', modality: 'financed' }).map(d => d.code);
    expect(codes).toContain('INC_PENSION_CERT');
    expect(codes).not.toContain('EMP_WORK_LETTER');
  });
});

describe('compatibilidad bancaria sin inventos', () => {
  it('sin fuente verificada nunca dice "cumple"', () => {
    const r = preliminaryBankCheck({ bankId: 'x', bankName: 'Banco X', maxFinancingPct: null, sourceUrl: null, sourceStatus: 'NO DISPONIBLE' }, 20, true);
    expect(r.status).toBe('REQUIRES_REVIEW');
  });
  it('con fuente verificada y exceso de financiamiento → no cumple criterio identificado', () => {
    const r = preliminaryBankCheck({ bankId: 'x', bankName: 'Banco X', maxFinancingPct: 80, sourceUrl: 'https://example.invalid/fuente', sourceStatus: 'VERIFICADA' }, 10, true);
    expect(r.status).toBe('DOES_NOT_MEET_IDENTIFIED');
  });
});
