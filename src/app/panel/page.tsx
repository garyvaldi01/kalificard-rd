'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { DEV_USERS, loadExpedientes, fmtMoney, type Role, type SessionUser, type Expediente } from '@/lib/store';

const ROLE_PERMISSIONS: Record<Role, string[]> = {
  SUPERADMIN: ['Todo el sistema', 'Todas las organizaciones', 'Auditoría global'],
  ADMINISTRADOR: ['Gestionar su inmobiliaria', 'Usuarios y roles de su organización', 'Ver expedientes de su organización'],
  AGENTE: ['Gestionar compradores autorizados', 'Crear y dar seguimiento a expedientes'],
  ANALISTA: ['Revisar expedientes y documentos', 'Registrar observaciones'],
  COMPRADOR: ['Administrar solo su propio expediente', 'Sin permiso para cambiar estados'],
};

export default function Panel() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaSecret, setMfaSecret] = useState<{ secretBase32: string; otpauthUrl: string } | null>(null);
  const [mfaEnableCode, setMfaEnableCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState('');
  const [serverExps, setServerExps] = useState<Expediente[] | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/expedientes', { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        setServerExps(json.expedientes as Expediente[]);
        return;
      }
    } catch { /* respaldo local abajo */ }
    setServerExps(null);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { credentials: 'include' });
        if (res.ok) {
          const json = await res.json();
          setUser(json.user as SessionUser);
          await refresh();
        }
      } catch { /* sin sesión */ }
    })();
  }, [refresh]);

  const expedientes = useMemo(() => {
    void tick;
    if (!user) return [];
    // Fuente autoritativa: servidor (ya filtrado por rol/org en el servidor).
    if (serverExps) return serverExps;
    // Respaldo local del MVP si el servidor no responde.
    const all = loadExpedientes();
    if (user.role === 'SUPERADMIN') return all;
    if (user.role === 'COMPRADOR') return all.filter(e => e.data.email === user.email);
    return all.filter(e => e.orgId === user.orgId);
  }, [user, serverExps, tick]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? 'Credenciales no válidas'); return; }
      if (json.mfaRequired) { setMfaRequired(true); setError(''); return; }
      setUser(json.user as SessionUser);
      setError('');
      await refresh();
    } catch {
      setError('No se pudo contactar el servidor de autenticación.');
    }
  }

  async function verifyMfa(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch('/api/auth/mfa/verify', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: mfaCode }),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? 'Código no válido'); return; }
      setUser(json.user as SessionUser);
      setMfaRequired(false);
      setError('');
      await refresh();
    } catch { setError('No se pudo verificar el código.'); }
  }

  async function mfaSetup() {
    const res = await fetch('/api/auth/mfa/setup', { method: 'POST', credentials: 'include' });
    const json = await res.json();
    if (res.ok) { setMfaSecret({ secretBase32: json.secretBase32, otpauthUrl: json.otpauthUrl }); setMfaMsg('Agrega el secreto a tu app autenticadora y confirma con un código.'); }
    else setMfaMsg(json.error ?? 'Error al iniciar el alta MFA.');
  }

  async function mfaEnable(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/auth/mfa/enable', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: mfaEnableCode }),
    });
    const json = await res.json();
    if (res.ok) {
      setMfaMsg('✓ MFA activado. La próxima vez te pediremos un código tras tu contraseña.');
      setMfaSecret(null);
      setUser(u => (u ? { ...u, mfaEnabled: true } : u));
    } else setMfaMsg(json.error ?? 'Código no válido.');
  }

  async function logout() {
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch { /* la cookie expira igual */ }
    setUser(null); setServerExps(null);
  }

  async function toggleStatus(exp: Expediente) {
    const next = exp.status === 'EN_REVISION' ? 'COMPLETADO' : 'EN_REVISION';
    try {
      const res = await fetch('/api/expedientes', {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: exp.code, status: next }),
      });
      if (res.ok) { await refresh(); setTick(t => t + 1); return; }
    } catch { /* respaldo local */ }
    const list = loadExpedientes();
    const target = list.find(x => x.id === exp.id);
    if (target && user) {
      target.status = next;
      target.audit.push({ at: new Date().toISOString(), actor: user.email, action: `Estado cambiado a ${next} (respaldo local)` });
      localStorage.setItem('kalificard_expedientes_v1', JSON.stringify(list));
      setTick(t => t + 1);
    }
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-14">
        <h1 className="font-display text-3xl font-bold">Panel empresarial</h1>
        <p className="mt-2 text-slate-600">Acceso por organización y rol, autenticado en el servidor. Cada inmobiliaria ve únicamente sus expedientes autorizados.</p>
        {mfaRequired ? (
          <form onSubmit={verifyMfa} className="mt-6 space-y-4 rounded-3xl border border-mist bg-white p-6 shadow-card">
            <p className="font-bold">Verificación en dos pasos</p>
            <p className="text-sm text-slate-600">Tu contraseña fue aceptada. Escribe el código de 6 dígitos de tu app autenticadora (vence en 5 minutos).</p>
            <label className="block"><span className="label">Código</span><input className="field" inputMode="numeric" autoComplete="one-time-code" required value={mfaCode} onChange={e => setMfaCode(e.target.value)} placeholder="000000" /></label>
            {error && <p className="text-sm font-bold text-red-700" role="alert">{error}</p>}
            <button className="btn-primary w-full" type="submit">Verificar y entrar</button>
          </form>
        ) : (
        <form onSubmit={login} className="mt-6 space-y-4 rounded-3xl border border-mist bg-white p-6 shadow-card">
          <label className="block"><span className="label">Correo</span><input className="field" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" /></label>
          <label className="block"><span className="label">Contraseña</span><input className="field" type="password" required value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" /></label>
          {error && <p className="text-sm font-bold text-red-700" role="alert">{error}</p>}
          <button className="btn-primary w-full" type="submit">Entrar al panel</button>
          {process.env.NODE_ENV !== 'production' && (
          <div className="rounded-xl bg-paper p-4 text-xs leading-relaxed text-slate-600">
            <strong>Cuentas semilla de desarrollo</strong> (solo visibles en desarrollo; en producción se crean con <code>npm run create-admin</code>):<br />
            {DEV_USERS.map(u => <span key={u.id} className="block">{u.role} · {u.email} · clave: {u.passwordHint}</span>)}
          </div>
          )}
        </form>
        )}
      </main>
    );
  }

  const totalDocs = expedientes.reduce((a, e) => a + e.data.documents.length, 0);
  const enRevision = expedientes.filter(e => e.status === 'EN_REVISION').length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Hola, {user.name.split(' ')[0]}</h1>
          <p className="mt-1 text-slate-600">{user.orgName} · <span className="rounded-full bg-ink px-3 py-1 text-xs font-bold text-white">{user.role}</span> · sesión servidor {serverExps ? '✓' : '(respaldo local)'}</p>
        </div>
        <div className="flex gap-2">
          <Link href="/precalificar" className="btn-primary !py-2.5 text-sm">Nueva precalificación</Link>
          <button className="btn-ghost !py-2.5 text-sm" onClick={() => void logout()}>Salir</button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2" aria-label="Permisos de tu rol">
        {ROLE_PERMISSIONS[user.role].map(p => <span key={p} className="rounded-full border border-lagoon bg-white px-3 py-1 text-xs font-bold text-lagoondeep">{p}</span>)}
      </div>

      <section className="mt-6 rounded-2xl border border-mist bg-white p-5 shadow-card" aria-label="Verificación en dos pasos">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-bold">Verificación en dos pasos (MFA) {user.mfaEnabled ? <span className="text-lagoon">· activa ✓</span> : <span className="text-slate-400">· inactiva</span>}</p>
          {!user.mfaEnabled && !mfaSecret && <button className="btn-ghost !py-2 text-sm" onClick={() => void mfaSetup()}>Activar MFA</button>}
        </div>
        {mfaSecret && (
          <div className="mt-3 space-y-3 text-sm">
            <p>1) Agrega este secreto en tu app autenticadora (Google/Microsoft Authenticator o similar):</p>
            <p className="break-all rounded-lg bg-paper p-3 font-mono text-xs">{mfaSecret.secretBase32}</p>
            <p className="break-all text-xs text-slate-500">{mfaSecret.otpauthUrl}</p>
            <form onSubmit={mfaEnable} className="flex flex-wrap items-end gap-2">
              <label className="block"><span className="label">2) Código de 6 dígitos</span><input className="field !w-40" inputMode="numeric" required value={mfaEnableCode} onChange={e => setMfaEnableCode(e.target.value)} /></label>
              <button className="btn-primary !py-2.5 text-sm" type="submit">Confirmar y activar</button>
            </form>
          </div>
        )}
        {mfaMsg && <p className="mt-3 text-sm font-bold text-lagoondeep" aria-live="polite">{mfaMsg}</p>}
        <p className="mt-2 text-xs text-slate-400">Al cerrar sesión se revocan todas tus sesiones (seguridad MVP). Guarda el secreto MFA como una contraseña: sin él no podrás entrar.</p>
      </section>

      <dl className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          ['Expedientes visibles para ti', String(expedientes.length)],
          ['Documentos recibidos', String(totalDocs)],
          ['En revisión', String(enRevision)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-mist bg-white p-5 shadow-card"><dt className="text-sm text-slate-500">{k}</dt><dd className="mt-1 font-display text-3xl font-bold">{v}</dd></div>
        ))}
      </dl>

      <h2 className="mt-10 font-display text-2xl font-bold">Expedientes</h2>
      <p className="mt-1 text-sm text-slate-500">Filtro de aislamiento aplicado en el servidor: {user.role === 'SUPERADMIN' ? 'ves todas las organizaciones.' : user.role === 'COMPRADOR' ? 'solo ves tu expediente.' : `solo ves expedientes de ${user.orgName}.`}</p>
      {expedientes.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-mist bg-white p-8 text-center text-slate-500">Aún no hay expedientes visibles. Crea el primero con “Nueva precalificación”.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {expedientes.map(e => {
            const r = e.resultSnapshot as { dti: number | null; financed?: { monthlyPayment: number } } | null;
            return (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mist bg-white p-5 shadow-card">
                <div>
                  <p className="font-bold">{e.code} · {e.data.fullName || 'Sin nombre'}</p>
                  <p className="text-sm text-slate-500">{e.data.residency} · {e.data.activity} · {new Date(e.createdAt).toLocaleDateString('es-DO')} · Docs: {e.data.documents.length} · {e.status}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm">DTI <strong>{r?.dti == null ? '—' : `${r.dti}%`}</strong>{r?.financed ? ` · Cuota esc. ${fmtMoney(r.financed.monthlyPayment, e.data.incomeCurrency)}` : ''}</span>
                  {user.role !== 'COMPRADOR' && (
                    <button className="btn-ghost !py-2 text-sm" onClick={() => void toggleStatus(e)}>{e.status === 'EN_REVISION' ? 'Marcar completado' : 'Marcar en revisión'}</button>
                  )}
                  <Link href={`/informe?exp=${e.code}`} className="btn-ghost !py-2 text-sm">Informe</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-10 font-display text-2xl font-bold">Registro de auditoría</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {expedientes.flatMap(e => e.audit.map((a, i) => <li key={`${e.id}-${i}`} className="rounded-xl bg-white px-4 py-2.5 shadow-sm"><strong>{e.code}</strong> · {new Date(a.at).toLocaleString('es-DO')} · {a.actor} · {a.action}</li>))}
        {expedientes.length === 0 && <li className="text-slate-400">Sin actividad registrada todavía.</li>}
      </ul>
      <p className="mt-6 text-xs text-slate-400">Persistencia autoritativa en servidor (private-data/, fuera del repo). Migración a PostgreSQL manteniendo estas rutas: ver DATABASE_SCHEMA.md · Seguridad: SECURITY.md.</p>
    </main>
  );
}
