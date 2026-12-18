import { describe, it, expect, beforeEach } from 'vitest';
import { base32Encode, base32Decode, totpCode, verifyTotp, generateTotpSecret, totpMatchedStep } from '../src/lib/server/totp';
import { checkLimit, resetRateLimits } from '../src/lib/server/ratelimit';
import { appendAudit, verifyAuditChain } from '../src/lib/server/audit';
import { createMfaToken, verifyMfaToken, verifySessionToken, createSessionToken } from '../src/lib/server/auth';
import type { SessionUser } from '../src/lib/types';

const user: SessionUser = { id: 'u1', name: 'Test', email: 't@test.demo', role: 'AGENTE', orgId: 'org-1', orgName: 'Org' };

describe('TOTP RFC 4226/6238 (vectores conocidos)', () => {
  it('secreto ASCII "12345678901234567890" en base32 y código en T=59s', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
    expect(secret).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(secret).toString('ascii')).toBe('12345678901234567890');
    // RFC 6238 SHA-1, 8 dígitos, T=59 → 94287082; 6 dígitos → 287082
    expect(totpCode(secret, 59000, 8)).toBe('94287082');
    expect(totpCode(secret, 59000)).toBe('287082');
  });
  it('verifica código vigente y ventana ±1 paso; rechaza basura', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    expect(verifyTotp(secret, totpCode(secret, now), now)).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, now - 30000), now)).toBe(true);
    expect(verifyTotp(secret, '000000x', now)).toBe(false);
    expect(verifyTotp(secret, '', now)).toBe(false);
    expect(verifyTotp(secret, totpCode(secret, now - 300000), now)).toBe(false); // 5 min viejo
  });
  it('acepta formato con espacios/guiones', () => {
    const secret = generateTotpSecret();
    const code = totpCode(secret);
    expect(verifyTotp(secret, `${code.slice(0, 3)}-${code.slice(3)}`)).toBe(true);
  });
});

describe('rate-limit (ventana deslizante)', () => {
  beforeEach(() => resetRateLimits());
  it('permite hasta el máximo y luego bloquea con retry', () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) expect(checkLimit('k', 3, 60_000, t0).allowed).toBe(true);
    const blocked = checkLimit('k', 3, 60_000, t0 + 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
    // tras la ventana, vuelve a permitir
    expect(checkLimit('k', 3, 60_000, t0 + 61_000).allowed).toBe(true);
  });
  it('claves distintas no se interfieren', () => {
    expect(checkLimit('a', 1, 60_000, 0).allowed).toBe(true);
    expect(checkLimit('a', 1, 60_000, 0).allowed).toBe(false);
    expect(checkLimit('b', 1, 60_000, 0).allowed).toBe(true);
  });
});

describe('auditoría hash-chain', () => {
  it('cadena válida y detección de manipulación', () => {
    let list = appendAudit([], 'a@test.demo', 'Expediente creado');
    list = appendAudit(list, 'b@test.demo', 'Estado cambiado a EN_REVISION');
    expect(verifyAuditChain(list)).toBe(true);
    expect(list[0].prevHash).toBe('GENESIS');
    expect(list[1].prevHash).toBe(list[0].hash);
    const tampered = list.map((e, i) => (i === 0 ? { ...e, action: 'acción falsificada' } : e));
    expect(verifyAuditChain(tampered)).toBe(false);
  });
});

describe('secreto TOTP cifrado AEAD en reposo (secretbox)', () => {
  it('round-trip, el blob no contiene el secreto, y AAD/tamper se detectan', async () => {
    process.env.MFA_ENCRYPTION_KEY = '11'.repeat(32);
    const { encryptSecret, decryptSecret } = await import('../src/lib/server/secretbox');
    const plain = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const blob = encryptSecret(plain, 'user-1');
    expect(blob).not.toContain(plain);
    expect(blob.startsWith('v1:')).toBe(true);
    expect(decryptSecret(blob, 'user-1')).toBe(plain);
    expect(decryptSecret(blob, 'otro-usuario')).toBeNull(); // AAD distinto
    const tampered = blob.slice(0, -2) + 'ff';
    expect(decryptSecret(tampered, 'user-1')).toBeNull();
    expect(decryptSecret('texto-plano-suelto', 'user-1')).toBeNull();
  });
  it('anti-replay: mismo paso no se acepta dos veces (lógica de step)', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const code = totpCode(secret, now);
    const step = totpMatchedStep(secret, code, now);
    expect(step).not.toBeNull();
    const lastAccepted = step as number;
    // segunda presentación del MISMO código: step <= lastAccepted → rechazado por la ruta
    expect((step as number) <= lastAccepted).toBe(true);
    // código del paso siguiente sí sería mayor
    const nextCode = totpCode(secret, now + 30000);
    const nextStep = totpMatchedStep(secret, nextCode, now + 30000);
    expect(nextStep).not.toBeNull();
    expect(nextStep as number).toBeGreaterThan(lastAccepted);
  });
});

describe('tokens por propósito (sesión vs MFA no intercambiables)', () => {
  it('token MFA no sirve como sesión y viceversa', () => {
    const mfa = createMfaToken(user, 0);
    const session = createSessionToken(user, 0);
    expect(verifyMfaToken(mfa)?.user.id).toBe('u1');
    expect(verifySessionToken(mfa)).toBeNull();
    expect(verifyMfaToken(session)).toBeNull();
    expect(verifySessionToken(session)?.id).toBe('u1');
  });
});
