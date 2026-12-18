'use client';
import { useMemo, useState } from 'react';
import { evaluate } from '@/lib/financial/engine';

/**
 * Calculadora de capacidad ANÓNIMA (sin registro, sin consulta crediticia).
 * La tasa/plazo son un ESCENARIO editable del usuario, nunca una oferta bancaria.
 */
export default function Simulator() {
  const [income, setIncome] = useState('120000');
  const [debts, setDebts] = useState('15000');
  const [price, setPrice] = useState('8000000');
  const [downPct, setDownPct] = useState('20');
  const [rate, setRate] = useState('10');
  const [years, setYears] = useState('20');

  const n = (s: string) => Number(s) || 0;
  const result = useMemo(() => {
    try {
      const p = n(price), d = (p * n(downPct)) / 100;
      return evaluate(
        { income: { grossMonthlyBase: n(income), additionalMonthly: 0, currency: 'DOP' }, monthlyObligations: n(debts), capitalAvailable: d, consentGiven: true },
        { propertyPrice: p, downPayment: d, annualRatePct: n(rate), termYears: Math.max(1, n(years)), currency: 'DOP' },
      );
    } catch { return null; }
  }, [income, debts, price, downPct, rate, years]);

  const dti = result?.dti;
  const label = dti == null ? 'Sin ingreso' : dti <= 36 ? 'Cómodo' : dti <= 45 ? 'Exigido' : 'Muy exigido';
  const barColor = dti == null ? '#94A3B8' : dti <= 36 ? '#0E7C7B' : dti <= 45 ? '#E9A331' : '#C0392B';

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="grid gap-4 sm:grid-cols-2">
        {([
          ['Ingreso mensual bruto (RD$)', income, setIncome],
          ['Obligaciones mensuales actuales (RD$)', debts, setDebts],
          ['Precio de la propiedad (RD$)', price, setPrice],
          ['Inicial (%)', downPct, setDownPct],
          ['Tasa anual del escenario (%)', rate, setRate],
          ['Plazo (años)', years, setYears],
        ] as const).map(([labelText, value, setter]) => (
          <label key={labelText} className="block">
            <span className="label">{labelText}</span>
            <input className="field" inputMode="decimal" value={value} onChange={(e) => setter(e.target.value)} aria-label={labelText} />
          </label>
        ))}
        <p className="text-xs leading-relaxed text-slate-500 sm:col-span-2">
          La tasa y el plazo son un escenario que tú eliges para explorar cifras. No son una tasa bancaria ni una oferta.
          Cambian según la entidad, el monto y tu perfil. Sin registro y sin consulta crediticia: esto no afecta tu crédito.
        </p>
      </div>
      <div className="rounded-2xl bg-ink p-6 text-white shadow-lift" aria-live="polite">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/60">Tu escenario</p>
        <p className="mt-3 font-display text-4xl font-bold">
          {result ? new Intl.NumberFormat('es-DO').format(result.financed?.monthlyPayment ?? 0) : '—'} <span className="text-lg text-white/70">RD$/mes</span>
        </p>
        <p className="text-sm text-white/70">cuota estimada · préstamo {result ? new Intl.NumberFormat('es-DO').format(result.financed?.loanAmount ?? 0) : '—'} RD$</p>
        <div className="mt-6">
          <div className="flex justify-between text-xs font-bold"><span>Relación deuda-ingreso (DTI)</span><span>{dti == null ? '—' : `${dti}% · ${label}`}</span></div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, dti ?? 0)}%`, background: barColor }} />
          </div>
          <p className="mt-2 text-xs text-white/60">DTI orientativo: hasta ~36% suele leerse cómodo y sobre ~45% muy exigido. No es un límite bancario universal: cada entidad tiene sus políticas.</p>
        </div>
        <ul className="mt-5 space-y-1.5 text-sm text-white/85">
          <li>Inicial del escenario: <strong>{downPct}%</strong> del precio</li>
          <li>Financiamiento requerido: <strong>{100 - n(downPct)}%</strong> del precio</li>
          <li>Ingreso total mensual: <strong>{result ? new Intl.NumberFormat('es-DO').format(result.totalMonthlyIncome) : '—'} RD$</strong></li>
        </ul>
      </div>
    </div>
  );
}
