'use client';
/**
 * Copia LOCAL del navegador (respaldo del MVP). La fuente autoritativa es
 * el SERVIDOR: /api/expedientes con sesión y aislamiento por organización.
 * Tipos compartidos en ./types (sin dependencias cliente/servidor).
 */
import type { Expediente, SessionUser } from './types';

export type { Role, SessionUser, WizardData, Expediente, ExpedienteStatus, AuditEntry } from './types';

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
