import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, createSessionToken, verifySessionToken } from '../src/lib/server/auth';
import { canViewExpediente, canChangeStatus, filterVisible } from '../src/lib/server/authz';
import type { Expediente, SessionUser } from '../src/lib/types';

const agentOrg1: SessionUser = { id: 'a1', name: 'Agente Uno', email: 'agente@org1.demo', role: 'AGENTE', orgId: 'org-1', orgName: 'Org 1' };
const buyer: SessionUser = { id: 'b1', name: 'Compradora', email: 'ana@correo.demo', role: 'COMPRADOR', orgId: 'org-1', orgName: 'Org 1' };
const superadmin: SessionUser = { id: 's1', name: 'Super', email: 'super@kalificard.demo', role: 'SUPERADMIN', orgId: 'kalificard', orgName: 'KalificaRD' };

const expDe = (orgId: string, email: string): Expediente => ({
  id: Math.random().toString(), code: 'KRD-X', orgId, createdAt: '', updatedAt: '', status: 'COMPLETADO',
  resultSnapshot: null, audit: [],
  data: { fullName: 'T', email, phone: '', nationality: '', residency: 'DO_RESIDENT', country: '', activity: 'EMPLOYEE', grossMonthly: '', incomeCurrency: 'DOP', monthlyObligations: '', capitalAvailable: '', modality: 'financed', consentData: true, consentCredit: false, documents: [] },
});

describe('contraseñas scrypt', () => {
  it('verifica la correcta y rechaza la incorrecta', () => {
    const stored = hashPassword('clave-segura-demo');
    expect(stored).not.toContain('clave-segura-demo');
    expect(verifyPassword('clave-segura-demo', stored)).toBe(true);
    expect(verifyPassword('otra-clave', stored)).toBe(false);
  });
  it('dos hashes de la misma clave difieren (salt aleatorio)', () => {
    expect(hashPassword('x'.repeat(8))).not.toBe(hashPassword('x'.repeat(8)));
  });
});

describe('sesión firmada', () => {
  it('round-trip válido', () => {
    const token = createSessionToken(agentOrg1);
    expect(verifySessionToken(token)?.email).toBe('agente@org1.demo');
  });
  it('token manipulado se rechaza', () => {
    const token = createSessionToken(agentOrg1);
    const [body] = token.split('.');
    expect(verifySessionToken(`${body}.firma-falsa`)).toBeNull();
    expect(verifySessionToken('')).toBeNull();
    expect(verifySessionToken(undefined)).toBeNull();
    expect(verifySessionToken('sin-punto')).toBeNull();
  });
});

describe('autorización y aislamiento entre organizaciones', () => {
  it('agente ve su org, no otra', () => {
    expect(canViewExpediente(agentOrg1, expDe('org-1', 'x@x.demo'))).toBe(true);
    expect(canViewExpediente(agentOrg1, expDe('org-2', 'x@x.demo'))).toBe(false);
  });
  it('comprador solo ve expedientes con su correo', () => {
    expect(canViewExpediente(buyer, expDe('org-1', 'ANA@correo.demo'))).toBe(true);
    expect(canViewExpediente(buyer, expDe('org-1', 'otro@correo.demo'))).toBe(false);
  });
  it('superadmin ve todo; comprador no cambia estados', () => {
    expect(canViewExpediente(superadmin, expDe('org-9', 'x@x.demo'))).toBe(true);
    expect(canChangeStatus(buyer)).toBe(false);
    expect(canChangeStatus(agentOrg1)).toBe(true);
    expect(canChangeStatus(superadmin)).toBe(true);
  });
  it('filterVisible aplica el aislamiento a una lista', () => {
    const list = [expDe('org-1', 'a@a.demo'), expDe('org-2', 'b@b.demo'), expDe('org-1', 'ana@correo.demo')];
    expect(filterVisible(agentOrg1, list)).toHaveLength(2);
    expect(filterVisible(buyer, list)).toHaveLength(1);
    expect(filterVisible(superadmin, list)).toHaveLength(3);
  });
});
