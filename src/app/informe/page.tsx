'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { loadExpedientes, fmtMoney, type Expediente } from '@/lib/store';
import { baseDocumentChecklist } from '@/lib/financial/profiles';

function InformeInner() {
  const params = useSearchParams();
  const code = params.get('exp');
  const [exp, setExp] = useState<Expediente | null>(null);

  useEffect(() => {
    (async () => {
      // Fuente autoritativa: servidor (requiere sesión autorizada o el código exacto).
      if (code) {
        try {
          const res = await fetch(`/api/expedientes?code=${encodeURIComponent(code)}`, { credentials: 'include' });
          if (res.ok) {
            const json = await res.json();
            if (json.expediente) { setExp(json.expediente as Expediente); return; }
          }
        } catch { /* respaldo local */ }
      }
      setExp(loadExpedientes().find(e => e.code === code) ?? null);
    })();
  }, [code]);

  if (!exp) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold">Informe no encontrado</h1>
        <p className="mt-3 text-slate-600">Este informe se genera en tu navegador tras completar la precalificación. Si acabas de completarla, vuelve al resultado y pulsa “Ver / descargar informe PDF”.</p>
        <Link href="/precalificar" className="btn-primary mt-6">Comenzar precalificación</Link>
      </main>
    );
  }

  const r = exp.resultSnapshot as {
    totalMonthlyIncome: number; monthlyObligations: number; dti: number | null;
    usableCapital: number; cashPurchaseCapacity: number | null;
    financed: { loanAmount: number; monthlyPayment: number; downPaymentPct: number } | null;
    warnings: string[];
  } | null;
  const d = exp.data;
  const pending = baseDocumentChecklist({ residency: d.residency as never, activity: d.activity as never, modality: d.modality })
    .filter(req => req.required && !d.documents.some(x => x.code === req.code));

  const Row = ({ k, v }: { k: string; v: string }) => (
    <div className="flex justify-between border-b border-mist py-2.5 text-[15px]"><dt className="text-slate-600">{k}</dt><dd className="font-bold">{v}</dd></div>
  );

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="no-print mb-5 flex flex-wrap gap-3">
        <a className="btn-primary" href={`/api/informe-pdf?code=${encodeURIComponent(exp.code)}`}>Descargar PDF (servidor)</a>
        <button className="btn-ghost" onClick={() => window.print()}>Imprimir hoja</button>
        <Link href="/precalificar" className="btn-ghost">Volver</Link>
      </div>
      <article className="print-sheet rounded-2xl border border-mist bg-white p-7 shadow-card sm:p-10">
        <header className="flex items-start justify-between border-b-2 border-ink pb-5">
          <div>
            <p className="font-display text-2xl font-bold">Kalifica<span className="text-lagoon">RD</span></p>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Informe de precalificación preliminar</p>
          </div>
          <div className="text-right text-sm">
            <p><strong>Expediente:</strong> {exp.code}</p>
            <p><strong>Fecha:</strong> {new Date(exp.createdAt).toLocaleDateString('es-DO')}</p>
            <p><strong>Estado:</strong> {exp.status}</p>
          </div>
        </header>

        <blockquote className="mt-5 rounded-xl border-l-4 border-amberbrand bg-paper p-4 text-sm leading-relaxed">
          Esta evaluación es preliminar, se basa en la información proporcionada y no constituye aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria.
        </blockquote>

        <h2 className="mt-7 font-display text-lg font-bold">Perfil del comprador</h2>
        <dl>
          <Row k="Nombre" v={d.fullName} />
          <Row k="Residencia" v={`${d.residency} (${d.country})`} />
          <Row k="Actividad" v={d.activity} />
          <Row k="Modalidad" v={d.modality === 'cash' ? 'De contado' : d.modality === 'financed' ? 'Con financiamiento' : 'Por decidir'} />
        </dl>

        <h2 className="mt-7 font-display text-lg font-bold">Capacidad estimada ({d.incomeCurrency})</h2>
        <dl>
          <Row k="Ingreso mensual total declarado" v={r ? fmtMoney(r.totalMonthlyIncome, d.incomeCurrency) : '—'} />
          <Row k="Obligaciones mensuales declaradas" v={r ? fmtMoney(r.monthlyObligations, d.incomeCurrency) : '—'} />
          <Row k="Relación deuda-ingreso (DTI)" v={r?.dti == null ? 'No calculable' : `${r.dti}%`} />
          <Row k="Capital usable (tras reserva)" v={r ? fmtMoney(r.usableCapital, d.incomeCurrency) : '—'} />
          <Row k="Precio objetivo" v={d.propertyPrice ? fmtMoney(Number(d.propertyPrice), d.incomeCurrency) : '—'} />
          <Row k="Monto a financiar (escenario)" v={r?.financed ? fmtMoney(r.financed.loanAmount, d.incomeCurrency) : '—'} />
          <Row k="Cuota mensual estimada del escenario" v={r?.financed ? `${fmtMoney(r.financed.monthlyPayment, d.incomeCurrency)}/mes` : '—'} />
          <Row k="Capacidad de compra de contado estimada" v={r?.cashPurchaseCapacity != null ? fmtMoney(r.cashPurchaseCapacity, d.incomeCurrency) : '—'} />
        </dl>
        {r?.warnings.map(w => <p key={w} className="mt-3 text-sm font-bold text-amber-700">⚠ {w}</p>)}

        <h2 className="mt-7 font-display text-lg font-bold">Documentación</h2>
        <p className="mt-2 text-sm font-bold text-lagoondeep">Recibidos ({d.documents.length}):</p>
        {d.documents.length ? <ul className="list-disc pl-5 text-sm text-slate-600">{d.documents.map(x => <li key={x.code}>{x.label} — {x.fileName} (recibido, pendiente de revisión)</li>)}</ul> : <p className="text-sm text-slate-500">Ninguno todavía.</p>}
        <p className="mt-3 text-sm font-bold text-amber-700">Pendientes obligatorios ({pending.length}):</p>
        {pending.length ? <ul className="list-disc pl-5 text-sm text-slate-600">{pending.map(x => <li key={x.code}>{x.label} — {x.reason}</li>)}</ul> : <p className="text-sm text-slate-500">Ninguno.</p>}

        <h2 className="mt-7 font-display text-lg font-bold">Próximos pasos</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-[15px] text-slate-700">
          <li>Completa los documentos pendientes según tu perfil.</li>
          <li>Comparte este informe solo con las entidades que tú autorices.</li>
          <li>El banco evaluará tu expediente con sus propias políticas — esta precalificación no sustituye esa evaluación.</li>
          <li>Si tus ingresos, deudas o capital cambian, actualiza tu expediente: las cifras cambian con tus datos.</li>
        </ol>

        <footer className="mt-9 border-t border-mist pt-4 text-xs leading-relaxed text-slate-400">
          KalificaRD · KalificaRD.com — Precalificación independiente. Motor de cálculo determinista v0.1.0. Sin verificación bancaria en esta etapa.
          Tus datos se tratan conforme a la Ley 172-13; puedes ejercer acceso, rectificación y eliminación escribiendo a hola@kalificard.com.
        </footer>
      </article>
    </main>
  );
}

export default function Informe() {
  return <Suspense fallback={<main className="mx-auto max-w-2xl px-4 py-16 text-center">Cargando informe…</main>}><InformeInner /></Suspense>;
}
