'use client';
/**
 * Persistencia LOCAL del MVP (navegador). La Fase 5/7 lo sustituye por
 * PostgreSQL vía API (ver DATABASE_SCHEMA.md); la interfaz se mantiene.
 * Aislamiento por organización: cada expediente guarda su orgId y el panel
 * filtra por la organización del usuario autenticado.
 */

export type Role = 'SUPERADMIN' | 'ADMINISTRADOR' | 'AGENTE' | 'ANALISTA' | 'COMPRADOR';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  orgId: string;
  orgName: string;
}

export interface WizardData {
  fullName: string;
  email: string;
  phone: string;
  nationality: string;
  residency: string;
  country: string;
  activity: string;
  employer?: string;
  seniorityMonths?: string;
  grossMonthly: string;
  netMonthly?: string;
  additionalMonthly?: string;
  incomeCurrency: string;
  monthlyObligations: string;
  capitalAvailable: string;
  reserveToRetain?: string;
  modality: 'cash' | 'financed' | 'undecided';
  propertyPrice?: string;
  downPayment?: string;
  propertyType?: string;
  propertyZone?: string;
  annualRatePct?: string; // NO es tasa bancaria: escenario elegido por el usuario
  termYears?: string;
  consentData: boolean;
  consentCredit: boolean;
  documents: { code: string; label: string; fileName?: string; status: 'pendiente' | 'cargado' | 'en-revision' }[];
}

export interface Expediente {
  id: string;
  code: string;
  orgId: string;
  createdAt: string;
  updatedAt: string;
  status: 'BORRADOR' | 'EN_REVISION' | 'COMPLETADO';
  data: WizardData;
  resultSnapshot: unknown;
  audit: { at: string; actor: string; action: string }[];
}

const KEY_EXP = 'kalificard_expedientes_v1';
const KEY_SESSION = 'kalificard_session_v1';

export function loadExpedientes(): Expediente[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(KEY_EXP) ?? '[]') as Expediente[]; } catch { return []; }
}
export function saveExpedientes(list: Expediente[]): void {
  localStorage.setItem(KEY_EXP, JSON.stringify(list));
}
export function loadSession(): SessionUser | null {
  if (typeof window === 'undefined') return null;
  try { return JSON.parse(localStorage.getItem(KEY_SESSION) ?? 'null') as SessionUser | null; } catch { return null; }
}
export function saveSession(u: SessionUser | null): void {
  if (u) localStorage.setItem(KEY_SESSION, JSON.stringify(u));
  else localStorage.removeItem(KEY_SESSION);
}

/** Cuentas de desarrollo (MVP local). En producción: autenticación real con MFA (ARCHITECTURE.md §4). */
export const DEV_USERS: (SessionUser & { passwordHint: string })[] = [
  { id: 'u-super', name: 'Super Admin KalificaRD', email: 'superadmin@kalificard.com', passwordHint: 'super123', role: 'SUPERADMIN', orgId: 'kalificard', orgName: 'KalificaRD (plataforma)' },
  { id: 'u-admin', name: 'María Inmobiliaria (Admin)', email: 'admin@inmobiliaria.demo', passwordHint: 'admin123', role: 'ADMINISTRADOR', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-agent', name: 'Carlos Agente', email: 'agente@inmobiliaria.demo', passwordHint: 'agente123', role: 'AGENTE', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-analyst', name: 'Lucía Analista', email: 'analista@inmobiliaria.demo', passwordHint: 'analista123', role: 'ANALISTA', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
  { id: 'u-buyer', name: 'Ana Compradora', email: 'compradora@kalificard.com', passwordHint: 'compradora123', role: 'COMPRADOR', orgId: 'org-demo-1', orgName: 'Inmobiliaria Demo RD' },
];

export const fmtMoney = (n: number | null | undefined, currency = 'DOP') =>
  n == null ? '—' : new Intl.NumberFormat('es-DO', { style: 'currency', currency: currency === 'DOP' ? 'DOP' : currency, maximumFractionDigits: 0 }).format(n);
