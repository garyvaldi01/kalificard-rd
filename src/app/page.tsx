import Link from 'next/link';
import Simulator from '@/components/Simulator';

const STEPS = [
  { t: 'Cuéntanos tu situación', d: 'Residencia, trabajo e ingresos. El formulario se adapta: si vives fuera o trabajas por tu cuenta, solo verás lo que aplica a ti.' },
  { t: 'Calculamos tu capacidad', d: 'DTI, inicial, cuota estimada y escenarios en tu moneda. Con fórmula financiera estándar y cada cifra explicada.' },
  { t: 'Recibes tu informe', d: 'Capacidad estimada, documentos recibidos y pendientes, y próximos pasos. En PDF, con tu número de expediente.' },
  { t: 'Lo compartes si quieres', d: 'La inmobiliaria o el banco ven solo lo que autorizas. Los compatibilidad por banco se muestran con su fuente — o como “pendiente de confirmación”, nunca inventadas.' },
];

const FAQS = [
  ['¿KalificaRD aprueba préstamos?', 'No. KalificaRD es una plataforma independiente de precalificación. No somos un banco ni una sociedad de información crediticia, y ninguna capacidad estimada constituye aprobación, oferta ni compromiso de ninguna entidad financiera. La decisión crediticia es siempre del banco.'],
  ['¿Consultar mi capacidad afecta mi crédito?', 'No. La calculadora es anónima y no consulta burós de crédito. Solo si tú autorizas expresamente una consulta específica, y únicamente a través de una sociedad de información crediticia supervisada, se realizaría.'],
  ['Vivo fuera de República Dominicana. ¿Puedo usar KalificaRD?', 'Sí. El sistema está diseñado para dominicanos residentes en RD, EE. UU., Europa u otros países, y también para extranjeros residentes y no residentes. El checklist documental se adapta a tu país de residencia y a tu actividad (asalariado, independiente, empresario, pensionado…).'],
  ['¿Qué documentos necesito?', 'Dependen de tu perfil. Un empleado necesita carta de trabajo y nómina; un independiente, declaraciones o estados bancarios; un pensionado, su certificación de pensión. El wizard te muestra la lista exacta para ti, con el motivo de cada documento.'],
  ['¿Las tasas que veo son las de un banco?', 'No. En el simulador la tasa es un escenario editable que tú eliges para explorar. Los porcentajes máximos de financiamiento por banco solo se muestran cuando están publicados en su fuente oficial, con enlace y fecha; si no, verás “pendiente de confirmación”.'],
  ['¿Quién ve mis documentos?', 'Solo las personas de tu organización inmobiliaria a las que autorizas, según tu consentimiento. Los documentos se guardan en almacenamiento privado y nunca en carpetas públicas. Puedes revocar el consentimiento y solicitar eliminación (Ley 172-13).'],
];

export default function Home() {
  return (
    <main>
      {/* HERO — la idea memorable: saber cuánto puedes comprar, en tu moneda, estés donde estés */}
      <section className="bg-ink text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div>
            <p className="text-sm font-bold text-amberbrand">Precalificación inmobiliaria · República Dominicana</p>
            <h1 className="mt-4 font-display text-[42px] font-bold leading-[1.05] tracking-tight sm:text-6xl">
              ¿Cuánto puedes comprar en RD?
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/80">
              Conoce tu capacidad de compra —de contado o financiada— antes de hablar con un banco. En pesos, dólares o euros.
              Seas dominicano en Santo Domingo, en Nueva York o en Madrid, o extranjero comprando en el Caribe.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/precalificar" className="btn-primary !bg-amberbrand !text-ink hover:!bg-amberbrand/90">Comenzar mi precalificación</Link>
              <Link href="#simulador" className="inline-flex items-center justify-center rounded-full border border-white/30 px-6 py-3 font-bold text-white transition hover:border-amberbrand hover:text-amberbrand">Probar el simulador anónimo</Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/70">
              <li>✓ Sin registro para calcular</li>
              <li>✓ Sin consulta a buró crediticio</li>
              <li>✓ Sin afirmaciones de aprobación</li>
            </ul>
          </div>
          <div className="rounded-3xl bg-white p-6 text-ink shadow-lift">
            <p className="font-display text-xl font-bold">Tu caso, en 30 segundos</p>
            <p className="mt-1 text-sm text-slate-500">Ejemplo ilustrativo (cifras ficticias, no una oferta):</p>
            <dl className="mt-5 space-y-3 text-[15px]">
              <div className="flex justify-between border-b border-mist pb-3"><dt>Ingreso mensual</dt><dd className="font-bold">RD$120,000</dd></div>
              <div className="flex justify-between border-b border-mist pb-3"><dt>Obligaciones actuales</dt><dd className="font-bold">RD$15,000</dd></div>
              <div className="flex justify-between border-b border-mist pb-3"><dt>Relación deuda-ingreso</dt><dd className="font-bold text-lagoon">12.5% · cómodo</dd></div>
              <div className="flex justify-between border-b border-mist pb-3"><dt>Propiedad objetivo</dt><dd className="font-bold">RD$8,000,000</dd></div>
              <div className="flex justify-between"><dt>Escenario ilustrativo (20 años)</dt><dd className="font-bold">≈ RD$57,901/mes</dd></div>
            </dl>
            <p className="mt-4 rounded-xl bg-paper p-3 text-xs leading-relaxed text-slate-500">
              Escenario editable con tasa hipotética del 10% anual. Cada entidad define sus condiciones; KalificaRD muestra solo las publicadas en fuente oficial.
            </p>
          </div>
        </div>
      </section>

      {/* SIMULADOR */}
      <section id="simulador" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Simula tu capacidad, sin entregar nada</h2>
        <p className="mt-3 max-w-2xl text-slate-600">Anónimo, sin registro y sin impacto crediticio. Ajusta las cifras y mira cómo cambian tu cuota y tu relación deuda-ingreso — luego, si quieres, genera tu expediente completo.</p>
        <div className="mt-8 rounded-3xl border border-mist bg-white p-5 shadow-card sm:p-8">
          <Simulator />
        </div>
      </section>

      {/* CÓMO FUNCIONA */}
      <section id="como-funciona" className="border-y border-mist bg-white">
        <div className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Cómo funciona KalificaRD</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.t} className="rounded-2xl border border-mist bg-paper p-6">
                <span className="font-display text-3xl font-bold text-lagoon">{i + 1}</span>
                <h3 className="mt-3 font-bold">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* PERFILES */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Hecho para cómo vives y trabajas</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ['Dominicano en RD', 'Cédula, nómina y capacidad en pesos o dólares.'],
            ['Dominicano en EE. UU. o Europa', 'Ingreso en USD/EUR con su traza de cambio, Income Tax donde aplique y checklist por país de residencia.'],
            ['Extranjero en RD o fuera de RD', 'Pasaporte/residencia, ruta documental propia y sin bloqueos suponiendo nacionalidad.'],
            ['Asalariado, independiente o empresario', 'Cada actividad acredita ingresos a su manera: carta de trabajo, declaraciones, estados financieros.'],
            ['Pensionado, rentista o inversionista', 'Pensión, rentas o capital propio como fuente demostrable de capacidad.'],
            ['Compra de contado o financiada', 'Calculamos ambos caminos, con los costos configurados de forma transparente.'],
          ].map(([t, d]) => (
            <article key={t} className="rounded-2xl border border-mist bg-white p-6 shadow-card">
              <h3 className="font-bold">{t}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{d}</p>
            </article>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-ink p-7 text-white">
          <div>
            <p className="font-display text-2xl font-bold">¿Eres inmobiliaria?</p>
            <p className="mt-1 max-w-xl text-white/75">Panel multiempresa con expedientes, roles, documentos con consentimiento y auditoría. Cada agencia ve solo lo suyo.</p>
          </div>
          <Link href="/panel" className="btn-primary !bg-amberbrand !text-ink hover:!bg-amberbrand/90">Ver el panel</Link>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-mist bg-white">
        <div className="mx-auto max-w-4xl scroll-mt-24 px-4 py-16">
          <h2 className="font-display text-3xl font-bold tracking-tight">Preguntas frecuentes</h2>
          <div className="mt-8 divide-y divide-mist">
            {FAQS.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer items-center justify-between font-bold">{q}<span className="text-lagoon group-open:rotate-45 transition">+</span></summary>
                <p className="mt-3 leading-relaxed text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
