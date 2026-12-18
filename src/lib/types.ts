/**
 * Tipos compartidos cliente/servidor (sin 'use client', sin node:*).
 * La persistencia autoritativa es el SERVIDOR (src/lib/server/db.ts);
 * el navegador conserva solo una copia/respaldo del MVP.
 */

export type Role = 'SUPERADMIN' | 'ADMINISTRADOR' | 'AGENTE' | 'ANALISTA' | 'COMPRADOR';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  orgId: string;
  orgName: string;
  /** Solo lo expone el servidor (publicUser); nunca el secreto. */
  mfaEnabled?: boolean;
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
  /** NO es tasa bancaria: escenario elegido por el usuario. */
  annualRatePct?: string;
  termYears?: string;
  consentData: boolean;
  consentCredit: boolean;
  documents: { code: string; label: string; fileName?: string; status: 'pendiente' | 'cargado' | 'en-revision' }[];
}

export type ExpedienteStatus = 'BORRADOR' | 'EN_REVISION' | 'COMPLETADO';

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  /** Cadena hash: ver src/lib/server/audit.ts */
  prevHash?: string;
  hash?: string;
}

/**
 * Registro de consentimiento en el momento de creación (Ley 172-13):
 * cuándo, con qué versión del texto, por qué canal y si autorizó compartir.
 */
export interface ConsentRecord {
  at: string;
  textVersion: string;
  channel: 'web-wizard' | 'panel';
  shareConsent: boolean;
}

export interface Expediente {
  id: string;
  code: string;
  orgId: string;
  createdAt: string;
  updatedAt: string;
  status: ExpedienteStatus;
  data: WizardData;
  resultSnapshot: unknown;
  audit: AuditEntry[];
  consentRecord?: ConsentRecord;
}
