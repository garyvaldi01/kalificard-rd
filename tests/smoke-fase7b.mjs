/**
 * Smoke E2E Fase 7b (Node ≥18, sin dependencias): MFA, revocación, rate-limit, PDF, cabeceras.
 * Uso: servidor en SMOKE_BASE (default http://localhost:3100) ya levantado.
 *   node tests/smoke-fase7b.mjs
 */
import crypto from 'node:crypto';

const BASE = process.env.SMOKE_BASE ?? 'http://localhost:3100';
let failures = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${extra}`); if (!ok) failures++; };

function jar() { return new Map(); }
async function call(j, method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (j && j.size) headers.cookie = [...j.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (j) for (const c of setCookies) {
    const [pair] = c.split(';');
    const idx = pair.indexOf('=');
    const name = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    if (value) j.set(name, value); else j.delete(name);
  }
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* binario/HTML */ }
  return { status: res.status, json, text, headers: res.headers };
}

// TOTP mínimo para el humo (mismo algoritmo RFC 4226/6238)
function base32Decode(s) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0; const bytes = [];
  for (const ch of s.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    value = (value << 5) | alphabet.indexOf(ch); bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(bytes);
}
function totp(secretB32, offsetSec = 0) {
  const counter = Math.floor(Date.now() / 30000) + Math.round(offsetSec / 30);
  const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', base32Decode(secretB32)).update(buf).digest();
  const o = h[h.length - 1] & 0x0f;
  const bin = ((h[o] & 0x7f) << 24) | ((h[o + 1] & 0xff) << 16) | ((h[o + 2] & 0xff) << 8) | (h[o + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, '0');
}

const agent = jar();

// 1) Login incorrecto → 401
let r = await call(jar(), 'POST', '/api/auth/login', { email: 'agente@inmobiliaria.demo', password: 'mala' });
check('login malo 401', r.status === 401);

// 2) Login agente OK (sin MFA aún)
r = await call(agent, 'POST', '/api/auth/login', { email: 'agente@inmobiliaria.demo', password: 'agente123' });
check('login agente OK', r.status === 200 && r.json.user?.role === 'AGENTE');

// 3) Crear expediente (snapshot falso) → servidor recalcula + consentimiento + hash-chain
const data = { fullName: 'Persona Prueba 7B', email: 'prueba7b@correo.demo', phone: '', nationality: 'Dominicana', residency: 'DO_RESIDENT', country: 'RD', activity: 'EMPLOYEE', grossMonthly: '120000', incomeCurrency: 'DOP', monthlyObligations: '15000', capitalAvailable: '2000000', modality: 'financed', propertyPrice: '8000000', downPayment: '2000000', annualRatePct: '10', termYears: '20', consentData: true, consentCredit: true, documents: [] };
r = await call(agent, 'POST', '/api/expedientes', { data, resultSnapshot: { dti: 999 } });
const exp = r.json?.expediente;
check('crear expediente 201', r.status === 201, exp?.code ?? '');
check('snapshot recalculado (dti 12.5, no 999)', exp?.resultSnapshot?.dti === 12.5);
check('consentimiento registrado', exp?.consentRecord?.textVersion === 'privacidad-v1-2026-12-18' && exp?.consentRecord?.shareConsent === true);
check('hash-chain genesis', exp?.audit?.[0]?.prevHash === 'GENESIS' && /^[a-f0-9]{64}$/.test(exp?.audit?.[0]?.hash ?? ''));
const code = exp.code;

// 4) Activar MFA: setup → enable con código correcto
r = await call(agent, 'POST', '/api/auth/mfa/setup');
const secret = r.json?.secretBase32;
check('MFA setup devuelve secreto', r.status === 200 && !!secret);
r = await call(agent, 'POST', '/api/auth/mfa/enable', { code: totp(secret) });
check('MFA enable con código válido', r.status === 200 && r.json.mfaEnabled === true);

// 5) Logout revoca la sesión: reusar cookie vieja → 401
const oldCookie = agent.get('kc_session');
r = await call(agent, 'POST', '/api/auth/logout');
check('logout OK', r.status === 200);
const reuse = jar(); reuse.set('kc_session', oldCookie);
r = await call(reuse, 'GET', '/api/expedientes');
check('sesión revocada tras logout → 401', r.status === 401);

// 6) Login ahora exige MFA: password OK → mfaRequired; código malo 401; bueno → sesión
const agent2 = jar();
r = await call(agent2, 'POST', '/api/auth/login', { email: 'agente@inmobiliaria.demo', password: 'agente123' });
check('login pide MFA', r.json?.mfaRequired === true);
r = await call(agent2, 'POST', '/api/auth/mfa/verify', { code: '000000' });
check('código MFA malo → 401', r.status === 401);
// El código del alta quedó consumido (anti-replay): se usa el del paso siguiente (+30s, ventana ±1).
r = await call(agent2, 'POST', '/api/auth/mfa/verify', { code: totp(secret, 30) });
check('código MFA bueno → sesión', r.status === 200 && r.json.user?.email === 'agente@inmobiliaria.demo');
r = await call(agent2, 'GET', '/api/auth/me');
check('me con sesión MFA → 200', r.status === 200);

// 7) PDF binario por código
{
  const res = await fetch(`${BASE}/api/informe-pdf?code=${code}`);
  const buf = Buffer.from(await res.arrayBuffer());
  check('PDF %PDF y tamaño', res.status === 200 && buf.subarray(0, 4).toString() === '%PDF' && buf.length > 1500, `bytes=${buf.length} tipo=${res.headers.get('content-type')}`);
}

// 8) Cabeceras de seguridad
{
  const res = await fetch(`${BASE}/`);
  check('CSP presente', (res.headers.get('content-security-policy') ?? '').includes("default-src 'self'"));
  check('X-Content-Type-Options nosniff', res.headers.get('x-content-type-options') === 'nosniff');
  check('X-Frame-Options DENY', res.headers.get('x-frame-options') === 'DENY');
}

// 9) Rate-limit: intentos repetidos con correo nuevo → aparece 429
{
  let saw429 = false;
  for (let i = 0; i < 14; i++) {
    const rr = await call(jar(), 'POST', '/api/auth/login', { email: 'fuerza@bruta.demo', password: 'x' });
    if (rr.status === 429) { saw429 = true; break; }
  }
  check('rate-limit login → 429', saw429);
}

console.log(failures === 0 ? '\nSMOKE FASE 7B: TODO OK' : `\nSMOKE FASE 7B: ${failures} FALLOS`);
process.exit(failures ? 1 : 0);
