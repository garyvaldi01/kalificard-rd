'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { evaluate } from '@/lib/financial/engine';
import { baseDocumentChecklist, preliminaryBankCheck, type BuyerProfile } from '@/lib/financial/profiles';
import { BANKS, BANK_NOTES } from '@/lib/banks';
import { loadExpedientes, saveExpedientes, fmtMoney, type WizardData, type Expediente } from '@/lib/store';

const DRAFT_KEY = 'kalificard_draft_v1';
const STEP_NAMES = ['Datos personales', 'Nacionalidad y residencia', 'Situación laboral', 'Ingresos', 'Obligaciones', 'Capital disponible', 'Propiedad objetivo', 'Documentación', 'Autorizaciones', 'Resultado'];

const EMPTY: WizardData = {
  fullName: '', email: '', phone: '', nationality: 'Dominicana', residency: 'DO_RESIDENT', country: 'República Dominicana',
  activity: 'EMPLOYEE', modality: 'financed',
  grossMonthly: '', incomeCurrency: 'DOP', monthlyObligations: '', capitalAvailable: '',
  propertyPrice: '', downPayment: '', annualRatePct: '10', termYears: '20',
  consentData: false, consentCredit: false, documents: [],
};

const RESIDENCY_OPTIONS = [
  ['DO_RESIDENT', 'Dominicano(a) residente en República Dominicana'],
  ['DO_US', 'Dominicano(a) residente en Estados Unidos'],
  ['DO_EUROPE', 'Dominicano(a) residente en Europa'],
  ['DO_OTHER_COUNTRY', 'Dominicano(a) residente en otro país'],
  ['FOREIGN_RESIDENT_DO', 'Extranjero residente en República Dominicana'],
  ['FOREIGN_NON_RESIDENT', 'Extranjero no residente'],
] as const;

const ACTIVITY_OPTIONS = [
  ['EMPLOYEE', 'Trabajador asalariado'],
  ['SELF_EMPLOYED', 'Trabajador independiente / profesional autónomo'],
  ['BUSINESS_OWNER', 'Empresario o accionista'],
  ['PENSIONER', 'Pensionado'],
  ['RENTIER', 'Rentista'],
  ['INVESTOR', 'Inversionista inmobiliario'],
  ['SHARED_INCOME', 'Comprador con ingresos compartidos'],
  ['OWN_RESOURCES', 'Comprador con recursos propios (contado)'],
] as const;

const num = (s?: string) => Number(s) || 0;

export default function Precalificar() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<WizardData>(EMPTY);
  const [expCode, setExpCode] = useState<string | null>(null);
  const [serverResult, setServerResult] = useState<unknown>(null);
  const [uploadMsg, setUploadMsg] = useState('');

  useEffect(() => {
    try { const raw = localStorage.getItem(DRAFT_KEY); if (raw) setData({ ...EMPTY, ...JSON.parse(raw) }); } catch { /* borrador corrupto: empezar de cero */ }
  }, []);
  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch { /* sin persistencia */ } }, [data]);

  const set = (patch: Partial<WizardData> | ((d: WizardData) => WizardData)) =>
    setData(d => (typeof patch === 'function' ? patch(d) : { ...d, ...patch }));

  const profile: BuyerProfile = useMemo(() => ({
    residency: data.residency as BuyerProfile['residency'],
    activity: data.activity as BuyerProfile['activity'],
    modality: data.modality,
  }), [data.residency, data.activity, data.modality]);

  const checklist = useMemo(() => baseDocumentChecklist(profile).map(req => ({
    ...req,
    loaded: data.documents.find(d => d.code === req.code),
  })), [profile, data.documents]);

  const localResult = useMemo(() => {
    try {
      return evaluate(
        {
          income: { grossMonthlyBase: num(data.grossMonthly), netMonthlyBase: data.netMonthly ? num(data.netMonthly) : null, additionalMonthly: num(data.additionalMonthly), currency: data.incomeCurrency },
          monthlyObligations: num(data.monthlyObligations),
          capitalAvailable: num(data.capitalAvailable),
          reserveToRetain: num(data.reserveToRetain),
          consentGiven: data.consentData,
        },
        data.propertyPrice ? {
          propertyPrice: num(data.propertyPrice), downPayment: num(data.downPayment),
          annualRatePct: num(data.annualRatePct) || 0, termYears: Math.max(1, num(data.termYears) || 20), currency: data.incomeCurrency,
        } : undefined,
      );
    } catch { return null; }
  }, [data]);

  const downPct = data.propertyPrice && num(data.propertyPrice) > 0 ? (num(data.downPayment) / num(data.propertyPrice)) * 100 : null;

  const canNext = () => {
    if (step === 0) return data.fullName.trim().length >= 3 && /.+@.+\..+/.test(data.email);
    if (step === 3) return num(data.grossMonthly) > 0;
    if (step === 8) return data.consentData;
    return true;
  };

  async function uploadFor(code: string, label: string, file: File) {
    setUploadMsg(`Subiendo ${label}…`);
    try {
      const form = new FormData();
      form.append('file', file); form.append('code', code);
      const res = await fetch('/api/documents', { method: 'POST', body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Error al subir');
      set(d => ({ ...d, documents: [...d.documents.filter(x => x.code !== code), { code, label, fileName: file.name, status: 'cargado' }] }));
      setUploadMsg(`✓ ${label}: recibido. Está pendiente de revisión humana; cargarlo no lo acredita como auténtico.`);
    } catch (e) {
      setUploadMsg(`No se pudo subir ${label}: ${e instanceof Error ? e.message : 'error'}`);
    }
  }

  async function finish() {
    const code = `KRD-${String(Date.now()).slice(-6)}`;
    const payload = {
      income: { grossMonthlyBase: num(data.grossMonthly), netMonthlyBase: data.netMonthly ? num(data.netMonthly) : null, additionalMonthly: num(data.additionalMonthly), currency: data.incomeCurrency },
      monthlyObligations: num(data.monthlyObligations),
      capitalAvailable: num(data.capitalAvailable),
      reserveToRetain: num(data.reserveToRetain),
      consentGiven: data.consentData,
      scenario: data.propertyPrice ? { propertyPrice: num(data.propertyPrice), downPayment: num(data.downPayment), annualRatePct: num(data.annualRatePct) || 0, termYears: Math.max(1, num(data.termYears) || 20), currency: data.incomeCurrency } : undefined,
    };
    let snapshot: unknown = localResult;
    try {
      const res = await fetch('/api/evaluate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const json = await res.json();
      if (res.ok) { snapshot = json.result; setServerResult(json); }
    } catch { /* se usa el cálculo local idéntico; el servidor es la fuente cuando responde */ }
    // Persistencia AUTORITATIVA en servidor (Fase 7). Respaldo local solo si falla.
    let finalCode = code;
    try {
      const res = await fetch('/api/expedientes', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, resultSnapshot: snapshot }),
      });
      const json = await res.json();
      if (res.ok && json.expediente?.code) {
        finalCode = json.expediente.code;
        const local = json.expediente as Expediente;
        saveExpedientes([local, ...loadExpedientes().filter(e => e.code !== local.code)]);
        setExpCode(finalCode);
        setStep(9);
        return;
      }
    } catch { /* respaldo local abajo */ }
    const exp: Expediente = {
      id: crypto.randomUUID(), code: finalCode, orgId: 'kalificard-public', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      status: 'COMPLETADO', data,
      resultSnapshot: snapshot,
      audit: [{ at: new Date().toISOString(), actor: data.email || 'comprador', action: 'Expediente creado y evaluado (precalificación preliminar) — respaldo local, servidor no respondió' }],
    };
    saveExpedientes([exp, ...loadExpedientes()]);
    setExpCode(finalCode);
    setStep(9);
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold tracking-tight">Tu precalificación</h1>
      <p className="mt-2 max-w-2xl text-slate-600">10 pasos cortos. Tu progreso se guarda en este dispositivo. Lo que no aplique a tu perfil, no se pregunta.</p>

      <div className="mt-8" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={10} aria-label={`Paso ${step + 1} de 10: ${STEP_NAMES[step]}`}>
        <div className="flex flex-wrap gap-1.5">
          {STEP_NAMES.map((n, i) => (
            <button key={n} onClick={() => i < step && setStep(i)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${i === step ? 'bg-ink text-white' : i < step ? 'bg-lagoon text-white' : 'bg-white text-slate-500 border border-mist'}`}>{i + 1}. {n}</button>
          ))}
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist"><div className="h-full bg-lagoon transition-all" style={{ width: `${((step + 1) / 10) * 100}%` }} /></div>
      </div>

      <section className="mt-6 rounded-3xl border border-mist bg-white p-6 shadow-card sm:p-8">
        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="label">Nombre completo *</span><input className="field" value={data.fullName} onChange={e => set({ fullName: e.target.value })} autoComplete="name" /></label>
            <label className="block"><span className="label">Correo electrónico *</span><input className="field" type="email" value={data.email} onChange={e => set({ email: e.target.value })} autoComplete="email" /></label>
            <label className="block"><span className="label">Teléfono (con código de país)</span><input className="field" value={data.phone} onChange={e => set({ phone: e.target.value })} placeholder="+1 809-000-0000" /></label>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Nacionalidad</span><input className="field" value={data.nationality} onChange={e => set({ nationality: e.target.value })} /></label>
            <label className="block"><span className="label">País de residencia</span><input className="field" value={data.country} onChange={e => set({ country: e.target.value })} /></label>
            <label className="block sm:col-span-2"><span className="label">Tu perfil de residencia</span>
              <select className="field" value={data.residency} onChange={e => set({ residency: e.target.value })}>
                {RESIDENCY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <span className="mt-1 block text-xs text-slate-500">Esto define qué documentos e identificaciones te pedimos — y cuáles no.</span>
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="label">Situación laboral</span>
              <select className="field" value={data.activity} onChange={e => set({ activity: e.target.value })}>
                {ACTIVITY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            {data.activity === 'EMPLOYEE' && <>
              <label className="block"><span className="label">Empleador</span><input className="field" value={data.employer ?? ''} onChange={e => set({ employer: e.target.value })} /></label>
              <label className="block"><span className="label">Antigüedad (meses)</span><input className="field" inputMode="numeric" value={data.seniorityMonths ?? ''} onChange={e => set({ seniorityMonths: e.target.value })} /></label>
            </>}
            {data.activity === 'SHARED_INCOME' && <p className="text-sm text-slate-600 sm:col-span-2">En el siguiente paso declara el ingreso total demostrable de todos los aportantes; en Documentación deberás evidenciar el de cada uno.</p>}
            {data.activity === 'OWN_RESOURCES' && <p className="text-sm text-slate-600 sm:col-span-2">Perfecto para contado: te pediremos evidencia del capital y su origen, no una relación laboral.</p>}
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Moneda de tus ingresos</span>
              <select className="field" value={data.incomeCurrency} onChange={e => set({ incomeCurrency: e.target.value })}>
                <option>DOP</option><option>USD</option><option>EUR</option>
              </select>
            </label>
            <label className="block"><span className="label">Ingreso mensual bruto *</span><input className="field" inputMode="decimal" value={data.grossMonthly} onChange={e => set({ grossMonthly: e.target.value })} /></label>
            <label className="block"><span className="label">Ingreso neto mensual (si lo conoces)</span><input className="field" inputMode="decimal" value={data.netMonthly ?? ''} onChange={e => set({ netMonthly: e.target.value })} /></label>
            <label className="block"><span className="label">Otros ingresos demostrables / mes</span><input className="field" inputMode="decimal" value={data.additionalMonthly ?? ''} onChange={e => set({ additionalMonthly: e.target.value })} /></label>
            <p className="text-xs leading-relaxed text-slate-500 sm:col-span-2">Calculamos en la moneda que declares. Nunca convertimos con una tasa inventada: si tu ingreso es en otra moneda, la conversión se registra con fuente y fecha en tu informe.</p>
          </div>
        )}

        {step === 4 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2"><span className="label">Obligaciones financieras mensuales totales ({data.incomeCurrency})</span><input className="field" inputMode="decimal" value={data.monthlyObligations} onChange={e => set({ monthlyObligations: e.target.value })} placeholder="Préstamos + tarjetas (cuotas)" />
              <span className="mt-1 block text-xs text-slate-500">Suma de cuotas mensuales. Con esto calculamos tu relación deuda-ingreso (DTI).</span>
            </label>
            {localResult?.dti != null && (
              <div className="rounded-xl bg-paper p-4 sm:col-span-2" aria-live="polite">
                <p className="font-bold">Tu DTI actual: {localResult.dti}%</p>
                <p className="text-sm text-slate-600">{localResult.dti <= 36 ? 'En rango cómodo como lectura orientativa.' : localResult.dti <= 45 ? 'Exigido: cada banco tiene su política; reducir deudas mejora tu capacidad.' : 'Muy exigido: probablemente necesites reducir obligaciones o aumentar el inicial.'} No es un límite bancario universal.</p>
              </div>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Capital disponible total ({data.incomeCurrency})</span><input className="field" inputMode="decimal" value={data.capitalAvailable} onChange={e => set({ capitalAvailable: e.target.value })} /></label>
            <label className="block"><span className="label">Reserva que quieres conservar (opcional)</span><input className="field" inputMode="decimal" value={data.reserveToRetain ?? ''} onChange={e => set({ reserveToRetain: e.target.value })} /></label>
            <p className="text-sm text-slate-600 sm:col-span-2">Capital usable tras tu reserva: <strong>{localResult ? fmtMoney(localResult.usableCapital, data.incomeCurrency) : '—'}</strong></p>
          </div>
        )}

        {step === 6 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">Modalidad</span>
              <select className="field" value={data.modality} onChange={e => set({ modality: e.target.value as WizardData['modality'] })}>
                <option value="financed">Con financiamiento (hipoteca)</option>
                <option value="cash">De contado</option>
                <option value="undecided">Aún no lo decido</option>
              </select>
            </label>
            <label className="block"><span className="label">Tipo de propiedad</span><input className="field" value={data.propertyType ?? ''} onChange={e => set({ propertyType: e.target.value })} placeholder="Apartamento, casa, villa…" /></label>
            <label className="block"><span className="label">Precio objetivo ({data.incomeCurrency})</span><input className="field" inputMode="decimal" value={data.propertyPrice ?? ''} onChange={e => set({ propertyPrice: e.target.value })} /></label>
            <label className="block"><span className="label">Zona / proyecto</span><input className="field" value={data.propertyZone ?? ''} onChange={e => set({ propertyZone: e.target.value })} /></label>
            {data.modality !== 'cash' && <>
              <label className="block"><span className="label">Inicial previsto ({data.incomeCurrency})</span><input className="field" inputMode="decimal" value={data.downPayment ?? ''} onChange={e => set({ downPayment: e.target.value })} /></label>
              <label className="block"><span className="label">Escenario: tasa anual % (tuya, no bancaria)</span><input className="field" inputMode="decimal" value={data.annualRatePct ?? ''} onChange={e => set({ annualRatePct: e.target.value })} /></label>
              <label className="block"><span className="label">Escenario: plazo (años)</span><input className="field" inputMode="numeric" value={data.termYears ?? ''} onChange={e => set({ termYears: e.target.value })} /></label>
            </>}
          </div>
        )}

        {step === 7 && (
          <div>
            <p className="text-sm text-slate-600">Documentos para tu perfil. Los obligatorios están marcados; cada uno dice para qué se pide. Puedes continuar sin subirlos ahora — quedarán como pendientes en tu informe.</p>
            <ul className="mt-4 space-y-3">
              {checklist.map(doc => (
                <li key={doc.code} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-mist p-4">
                  <div className="min-w-[220px]">
                    <p className="font-bold text-[15px]">{doc.label} {doc.required && <span className="text-lagoon">*</span>}</p>
                    <p className="text-xs text-slate-500">{doc.reason}{doc.foreignEquivalentAccepted ? ' · Se acepta equivalente del país de residencia.' : ''}</p>
                    <p className="mt-1 text-xs font-bold">{doc.loaded ? <span className="text-lagoon">✓ Recibido ({doc.loaded.fileName}) — pendiente de revisión</span> : <span className="text-slate-400">Pendiente</span>}</p>
                  </div>
                  <label className="btn-ghost cursor-pointer !py-2 text-sm">
                    {doc.loaded ? 'Reemplazar' : 'Subir'} (PDF/JPG/PNG)
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="sr-only"
                      onChange={e => { const f = e.target.files?.[0]; if (f) void uploadFor(doc.code, doc.label, f); }} />
                  </label>
                </li>
              ))}
            </ul>
            {uploadMsg && <p className="mt-4 text-sm font-bold text-lagoondeep" aria-live="polite">{uploadMsg}</p>}
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4">
            <label className="flex gap-3 rounded-xl bg-paper p-4">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-[#0E7C7B]" checked={data.consentData} onChange={e => set({ consentData: e.target.checked })} />
              <span className="text-sm leading-relaxed"><strong>Autorizo el tratamiento de mis datos personales</strong> para generar mi precalificación (Ley 172-13). Sé que puedo revocar el consentimiento y solicitar acceso, rectificación u eliminación escribiendo a hola@kalificard.com. *</span>
            </label>
            <label className="flex gap-3 rounded-xl bg-paper p-4">
              <input type="checkbox" className="mt-1 h-5 w-5 accent-[#0E7C7B]" checked={data.consentCredit} onChange={e => set({ consentCredit: e.target.checked })} />
              <span className="text-sm leading-relaxed"><strong>Autorizo compartir mi informe</strong> con la inmobiliaria/banco que yo designe. Esta casilla <u>no</u> autoriza consultas a burós de crédito: eso requeriría un consentimiento expreso y específico posterior.</span>
            </label>
            <p className="text-xs text-slate-500">KalificaRD no opera como sociedad de información crediticia ni emite reportes de crédito. Ver <Link className="font-bold text-lagoon" href="/legal#privacidad">Política de privacidad</Link>.</p>
          </div>
        )}

        {step === 9 && (
          <div aria-live="polite">
            {localResult ? (
              <>
                <h2 className="font-display text-2xl font-bold">Tu precalificación preliminar</h2>
                {expCode && <p className="mt-1 text-sm text-slate-500">Expediente <strong className="text-ink">{expCode}</strong> · {new Date().toLocaleDateString('es-DO')} {serverResult != null && '· recalculado en servidor ✓'}</p>}
                <blockquote className="mt-4 rounded-xl border-l-4 border-amberbrand bg-paper p-4 text-sm leading-relaxed">
                  Esta evaluación es preliminar, se basa en la información proporcionada y no constituye aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria.
                </blockquote>
                <dl className="mt-6 grid gap-3 sm:grid-cols-2">
                  {[
                    ['Ingreso mensual total', fmtMoney(localResult.totalMonthlyIncome, data.incomeCurrency)],
                    ['Obligaciones mensuales', fmtMoney(localResult.monthlyObligations, data.incomeCurrency)],
                    ['Relación deuda-ingreso (DTI)', localResult.dti == null ? 'No calculable (sin ingreso)' : `${localResult.dti}%`],
                    ['Capital usable (tras reserva)', fmtMoney(localResult.usableCapital, data.incomeCurrency)],
                    ['Precio objetivo', data.propertyPrice ? fmtMoney(num(data.propertyPrice), data.incomeCurrency) : '—'],
                    ['Cuota estimada del escenario', localResult.financed ? `${fmtMoney(localResult.financed.monthlyPayment, data.incomeCurrency)}/mes` : '—'],
                    ['Monto a financiar (escenario)', localResult.financed ? fmtMoney(localResult.financed.loanAmount, data.incomeCurrency) : '—'],
                    ['Capacidad de contado estimada', localResult.cashPurchaseCapacity != null ? fmtMoney(localResult.cashPurchaseCapacity, data.incomeCurrency) : '—'],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-paper p-4"><dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{k}</dt><dd className="mt-1 text-lg font-bold">{v}</dd></div>
                  ))}
                </dl>
                {localResult.warnings.map(w => <p key={w} className="mt-3 text-sm font-bold text-amber-700">⚠ {w}</p>)}

                <h3 className="mt-8 font-display text-xl font-bold">Compatibilidad preliminar por banco</h3>
                <p className="mt-1 text-sm text-slate-500">Solo comparamos contra datos publicados en fuente oficial. Sin fuente verificada no emitimos juicio — y nunca una probabilidad de aprobación.</p>
                <ul className="mt-4 space-y-3">
                  {BANKS.map(bank => {
                    const hasDocs = checklist.filter(d => d.required).every(d => d.loaded);
                    const chk = preliminaryBankCheck(bank, downPct, (checklist.length && hasDocs) ? true : null);
                    return (
                      <li key={bank.bankId} className="rounded-xl border border-mist p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong>{bank.bankName}</strong>
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${chk.status === 'DOES_NOT_MEET_IDENTIFIED' ? 'bg-red-100 text-red-800' : chk.status === 'MEETS_PUBLISHED_DOCUMENTARY' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                            {chk.status === 'DOES_NOT_MEET_IDENTIFIED' ? 'No cumple un criterio identificado' : chk.status === 'MEETS_PUBLISHED_DOCUMENTARY' ? 'Cumple requisitos documentales publicados' : chk.status === 'INSUFFICIENT_INFO' ? 'Información insuficiente' : 'Requiere revisión / pendiente de confirmación'}
                          </span>
                        </div>
                        {bank.maxFinancingPct != null && <p className="mt-1 text-sm text-slate-600">Financiamiento máximo publicado: {bank.maxFinancingPct}%{BANK_NOTES[bank.bankId] ? ` — ${BANK_NOTES[bank.bankId]}` : ''}</p>}
                        {chk.notes.map(n => <p key={n} className="mt-1 text-sm text-slate-500">{n}</p>)}
                        <p className="mt-1 text-xs text-slate-400">Fuente: {bank.sourceUrl ? <a className="text-lagoon underline" href={bank.sourceUrl} target="_blank" rel="noreferrer">{bank.sourceUrl}</a> : 'No disponible aún'} · Estado: <strong>{bank.sourceStatus}</strong> · Consulta: 2026-12-18</p>
                      </li>
                    );
                  })}
                </ul>

                <div className="mt-8 flex flex-wrap gap-3">
                  {expCode && <Link href={`/informe?exp=${expCode}`} className="btn-primary">Ver / descargar informe PDF</Link>}
                  <button className="btn-ghost" onClick={() => { localStorage.removeItem(DRAFT_KEY); setData(EMPTY); setStep(0); setExpCode(null); }}>Empezar otra evaluación</button>
                </div>
              </>
            ) : <p>No hay datos suficientes para calcular todavía. Vuelve a los pasos anteriores.</p>}
          </div>
        )}

        {step < 9 && (
          <div className="mt-8 flex items-center justify-between border-t border-mist pt-5">
            <button className="btn-ghost" disabled={step === 0} onClick={() => setStep(s => Math.max(0, s - 1))}>Atrás</button>
            {step === 8 ? (
              <button className="btn-primary" disabled={!canNext()} onClick={() => void finish()}>Generar mi precalificación</button>
            ) : (
              <button className="btn-primary" disabled={!canNext()} onClick={() => setStep(s => Math.min(9, s + 1))}>Continuar</button>
            )}
          </div>
        )}
      </section>
      <p className="mt-4 text-center text-xs text-slate-400">Tus documentos viajan cifrados y se guardan en almacenamiento privado. Nunca en carpetas públicas.</p>
    </main>
  );
}
