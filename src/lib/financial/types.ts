/**
 * Tipos del motor financiero de KalificaRD.
 * Determinista y sin dependencias: ningún valor bancario vive aquí.
 * Todo %/tasa/plazo que dependa de una entidad es parámetro (configurable)
 * o null = NO DISPONIBLE (nunca se inventa un default bancario).
 */

export type CurrencyCode = string; // ISO 4217 libre (DOP, USD, EUR, ...)

export interface FxConversion {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  amount: number;
  /** Tasa verificable aportada por el llamante; el motor nunca la inventa. */
  rate: number;
  source: string;
  consultedAt: string; // ISO date
}

export interface FxResult {
  convertedAmount: number;
  trace: FxConversion;
}

export interface IncomeBreakdown {
  grossMonthlyBase: number;
  netMonthlyBase?: number | null;
  additionalMonthly: number; // demostrable declarado
  /** Moneda en que se evaluó (ya convertida por el llamante con traza FX). */
  currency: CurrencyCode;
}

export interface ScenarioAssumptions {
  /** Precio de la propiedad en `currency`. */
  propertyPrice: number;
  /** Inicial disponible aplicado (mismo monto/moneda). */
  downPayment: number;
  /** Tasa anual nominal % del escenario HIPOTÉTICO elegido por el usuario.
   *  No es una tasa bancaria publicada: la UI lo etiqueta como escenario. */
  annualRatePct: number;
  termYears: number;
  /** Gastos de adquisición configurables (pueden ser 0 si no se estiman). */
  closingCostsPct?: number | null; // % sobre el precio
  closingCostsFixed?: number | null; // monto fijo en `currency`
  /** Impuestos/tasas de transferencia: solo si se configuran con fuente. */
  transferTaxPct?: number | null;
  currency: CurrencyCode;
}

export interface FinancialInput {
  income: IncomeBreakdown;
  monthlyObligations: number; // total obligaciones financieras mensuales declaradas
  capitalAvailable: number; // disponible total (inicial + costos)
  reserveToRetain?: number; // reserva que el usuario quiere conservar
  consentGiven: boolean;
}

export interface FinancialResult {
  grossMonthlyIncome: number;
  netMonthlyIncome: number | null;
  totalMonthlyIncome: number;
  monthlyObligations: number;
  /** null cuando no hay ingreso > 0 (información insuficiente, no 0%). */
  dti: number | null;
  dtiFlag: 'ok' | 'insufficient-income' | 'invalid';
  capitalAvailable: number;
  usableCapital: number; // capital - reserva
  cashPurchaseCapacity: number | null; // precio máx. de contado estimado
  financed: {
    loanAmount: number;
    monthlyPayment: number;
    downPaymentPct: number;
    closingAndTaxes: number;
    totalAcquisitionCost: number;
  } | null;
  /** Capacidad de pago mensual declarada por el usuario (si la dio). */
  warnings: string[];
}
