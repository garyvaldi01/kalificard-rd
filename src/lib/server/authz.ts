import type { Expediente, Role, SessionUser } from '../types';

/**
 * Autorización por rol + aislamiento por organización (puro, testeable).
 * SUPERADMIN ve todo; personal de una org solo su org; COMPRADOR solo lo suyo.
 * La aplicación se hace EN EL SERVIDOR (la UI solo refleja, nunca decide).
 */
export function canViewExpediente(user: SessionUser, exp: Pick<Expediente, 'orgId' | 'data'>): boolean {
  if (user.role === 'SUPERADMIN') return true;
  if (user.role === 'COMPRADOR') return exp.data.email.toLowerCase() === user.email.toLowerCase();
  return exp.orgId === user.orgId;
}

export function filterVisible(user: SessionUser, list: Expediente[]): Expediente[] {
  return list.filter(exp => canViewExpediente(user, exp));
}

const CAN_CHANGE_STATUS: Record<Role, boolean> = {
  SUPERADMIN: true,
  ADMINISTRADOR: true,
  ANALISTA: true,
  AGENTE: true,
  COMPRADOR: false,
};

export function canChangeStatus(user: SessionUser): boolean {
  return CAN_CHANGE_STATUS[user.role];
}

/** Org con la que se crea un expediente: la del usuario en sesión; pública si es anónimo. */
export function orgForCreation(user: SessionUser | null, requestedOrgId?: string): string {
  if (user && user.role !== 'SUPERADMIN') return user.orgId;
  if (user?.role === 'SUPERADMIN' && requestedOrgId) return requestedOrgId;
  return requestedOrgId && user ? requestedOrgId : 'kalificard-public';
}
