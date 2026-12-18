import Link from 'next/link';
import Simulator from '@/components/Simulator';

/**
 * Portada KalificaRD — embudo de UN objetivo (precalificación gratis),
 * concepto adaptado de referencias US de pre-qualification a República
 * Dominicana: independiente, multibanco, diáspora y sin buró en la calculadora.
 * Análisis completo: CONCEPT_REFERENCE_ANALYSIS.md
 */

const PROMISE_CHIPS = ['$0 costo', '≈ 5 minutos', 'Sin buró en la calculadora', 'RD$ · US$ · EUR'];

const STEPS = [
  { t: 'Calcula en anónimo', d: 'Tu capacidad en 2 minutos sin registro y sin consulta crediticia. Ves tu DTI y tu cuota estimada al instante.' },
  { t: 'Completa tu perfil', d: 'Residencia y actividad definen el formulario: dominicano en RD, en EE. UU. o Europa, extranjero, asalariado, independiente, pensionado…' },
  { t: 'Revisión humana', d: 'Una persona revisa tus documentos y marca qué falta según tu perfil. Cargar un documento no lo declara auténtico automáticamente.' },
  { t: 'Informe y comparativa', d: 'Capacidad estimada, documentos, próximos pasos y compatibilidad con bancos — solo con datos publicados en fuente oficial, con enlace y fecha.' },
];

const OUTCOMES = [
  ['01', 'Conoce tu rango', 'Precio de contado y monto financiable estimado, en tu moneda, antes de visitar propiedades.'],
  ['02', 'Presupuesta tu cuota', 'Cuota mensual del escenario que elijas, con DTI explicado en lenguaje claro — sin venderte un préstamo.'],
  ['03', 'Llega preparado', 'Checklist documental exacta para tu perfil y país de residencia, lista para tu inmobiliaria o el banco.'],
  ['04', 'Entiende tu posición', 'Qué mejorar para acercarte: bajar obligaciones, subir el inicial o ajustar plazo — con tus propios números.'],
];

const TRUST = [
  ['Independiente, de verdad', 'No somos un banco ni originamos préstamos: por eso podemos comparar varios bancos en vez de empujarte uno solo.'],
  ['Revisión humana', 'Analistas revisan expedientes y documentos. Ninguna IA aprueba, inventa ingresos ni oculta inconsistencias.'],
  ['Evidencia visible', 'Cada porcentaje bancario muestra su fuente oficial y fecha de consulta — o dice “pendiente de confirmación”. Nunca relleno.'],
  ['Privacidad por etapas', 'Calcular no consulta burós. Tus documentos viven en almacenamiento privado y solo ve quien tú autorizas (Ley 172-13).'],
];

const FAQS = [
  ['¿Precalificación de KalificaRD o aprobación bancaria: cuál es la diferencia?', 'La precalificación de KalificaRD es una evaluación preliminar e independiente basada en lo que declaras: capacidad, DTI, inicial y preparación documental. La aprobación bancaria la decide cada banco tras verificar ingresos, crédito, tasación y sus propias políticas. Una no sustituye la otra — por eso nunca afirmamos que estás aprobado.'],
  ['¿Cuánto cuesta y cuánto toma?', '$0 para el comprador en esta etapa, y el formulario toma unos 5 minutos orientativos (10 pasos cortos, con progreso guardado en tu dispositivo por si te detienes).'],
  ['¿Consultar mi capacidad afecta mi crédito?', 'No. La calculadora es anónima y no consulta burós. KalificaRD no opera como sociedad de información crediticia. Si en el futuro un banco necesita consultar tu historial, será con tu consentimiento expreso y específico, a través de la entidad autorizada.'],
  ['Vivo fuera de República Dominicana. ¿Puedo usar KalificaRD?', 'Sí — es nuestro caso central. Dominicanos en EE. UU., Europa u otros países, y extranjeros residentes o no residentes: el checklist se adapta a tu país de residencia y acepta equivalentes extranjeros (Income Tax, estados bancarios locales, certificaciones de pensión…).'],
  ['¿Qué documentos necesito?', 'Dependen de tu perfil: un asalariado, carta de trabajo y nómina; un independiente, declaraciones o estados; un pensionado, su certificación. El wizard te muestra la lista exacta para ti, con el motivo de cada documento.'],
  ['¿Las tasas que veo son las de un banco concreto?', 'No. En el simulador la tasa es un escenario editable que tú eliges. Los máximos de financiamiento por banco solo aparecen cuando están publicados en su fuente oficial (APAP, BHD, Banesco, Scotiabank verificados el 2026-12-18; otros figuran como no disponibles, sin inventar).'],
  ['¿Quién ve mis documentos?', 'Solo las personas autorizadas de tu organización inmobiliaria, según tu consentimiento, con registro de auditoría. Puedes revocar el consentimiento y solicitar eliminación escribiéndonos.'],
];

export default function Home() {
  return (
    <main>
      {/* HERO — una promesa, un objetivo */}
      <section className="bg-ink text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
          <div>
            <p className="text-sm font-bold text-amberbrand">Precalificación inmobiliaria independiente · República Dominicana</p>
            <h1 className="mt-4 font-display text-[42px] font-bold leading-[1.05] tracking-tight sm:text-6xl">
              Tu capacidad de compra en RD, clara en minutos.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/80">
              Gratis, sin registro para calcular y sin consulta a buró. En pesos, dólares o euros — vivas en Santo Domingo, en Nueva York o en Madrid.
              Y sin que nadie te venda el préstamo de un solo banco: aquí comparas con evidencia.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Promesa del servicio">
              {PROMISE_CHIPS.map(c => (
                <li key={c} className="rounded-full border border-white/25 px-3.5 py-1.5 text-sm font-bold text-white/90">{c}</li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/precalificar" className="btn-primary !bg-amberbrand !text-ink hover:!bg-amberbrand/90">Precalificarme gratis</Link>
              <Link href="#simulador" className="inline-flex items-center justify-center rounded-full border border-white/30 px-6 py-3 font-bold text-white transition hover:border-amberbrand hover:text-amberbrand">Calcular en anónimo primero</Link>
            </div>
            <p className="mt-4 max-w-lg text-xs leading-relaxed text-white/50">
              Evaluación preliminar e informativa, basada en la información que proporcionas. No es aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria.
            </p>
          </div>
          <div className="rounded-3xl bg-white p-6 text-ink shadow-lift">
            <p className="font-display text-xl font-bold">Un ejemplo, con tus números</p>
            <p className="mt-1 text-sm text-slate-500">Caso ilustrativo ficticio — el tuyo se calcula en el simulador de abajo:</p>
            <dl className="mt-5 space-y-3 text-[15px]">
              <div className="flex justify-between border-b border-mist pb-3"><dt>Ingreso mensual</dt><dd className="font-bold">RD$120,000</dd></div>
              <div className="flex justify-between border-b border-mist pb-3"><dt>Obligaciones actuales</dt><dd className="font-bold">RD$15,000</dd></div>
              <div>
                <div className="flex justify-between"><dt>Relación deuda-ingreso</dt><dd className="font-bold text-lagoon">12.5% · cómodo</dd></div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-mist"><div className="h-full w-[13%] rounded-full bg-lagoon" /></div>
                <p className="mt-1 text-xs text-slate-400">Orientativo: ~36% cómodo, ~45%+ muy exigido. Cada banco tiene sus políticas.</p>
              </div>
              <div className="flex justify-between border-b border-mist pb-3 pt-1"><dt>Propiedad objetivo</dt><dd className="font-bold">RD$8,000,000</dd></div>
              <div className="flex justify-between"><dt>Escenario ilustrativo (20 años)</dt><dd className="font-bold">≈ RD$57,901/mes</dd></div>
            </dl>
            <p className="mt-4 rounded-xl bg-paper p-3 text-xs leading-relaxed text-slate-500">
              Escenario editable con tasa hipotética del 10% anual. No es una tasa bancaria ni una oferta.
            </p>
          </div>
        </div>
      </section>

      {/* SIMULADOR ANÓNIMO */}
      <section id="simulador" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Empieza sin entregar nada</h2>
        <p className="mt-3 max-w-2xl text-slate-600">Anónimo, sin registro y sin impacto crediticio — declarado así, sin letra pequeña contradictoria. Ajusta las cifras y observa tu cuota y tu DTI.</p>
        <div className="mt-8 rounded-3xl border border-mist bg-white p-5 shadow-card sm:p-8">
          <Simulator />
        </div>
      </section>

      {/* PROCESO EN 4 PASOS */}
      <section id="como-funciona" className="border-y border-mist bg-white">
        <div className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">De la duda al plan, en cuatro pasos</h2>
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

      {/* RESULTADOS PARA EL COMPRADOR */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Tu precalificación te sirve para…</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {OUTCOMES.map(([num, t, d]) => (
            <article key={t} className="rounded-2xl border border-mist bg-white p-6 shadow-card">
              <p className="font-display text-sm font-bold tracking-widest text-lagoon">{num}</p>
              <h3 className="mt-2 font-bold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{d}</p>
            </article>
          ))}
        </div>

        <h3 className="mt-14 text-center font-display text-2xl font-bold sm:text-3xl">Hecho para cómo vives y trabajas</h3>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ['Dominicano en RD', 'Cédula, nómina y capacidad en pesos o dólares.'],
            ['Dominicano en EE. UU. o Europa', 'Ingreso en USD/EUR con traza de cambio, Income Tax donde aplique y checklist por país de residencia.'],
            ['Extranjero en RD o fuera de RD', 'Pasaporte/residencia y ruta documental propia — sin asumir nacionalidad ni bloquearte.'],
            ['Asalariado, independiente o empresario', 'Cada actividad acredita ingresos a su manera: carta de trabajo, declaraciones, estados financieros.'],
            ['Pensionado, rentista o inversionista', 'Pensión, rentas o capital propio como fuente demostrable de capacidad.'],
            ['Contado o financiado', 'Ambos caminos calculados, con los costos configurados de forma transparente.'],
          ].map(([t, d]) => (
            <article key={t} className="rounded-2xl border border-mist bg-white p-6 shadow-card">
              <h4 className="font-bold">{t}</h4><p className="mt-2 text-sm leading-relaxed text-slate-600">{d}</p>
            </article>
          ))}
        </div>
      </section>

      {/* CONFIANZA / INDEPENDENCIA */}
      <section className="border-y border-mist bg-ink text-white">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Guía que no te vende un préstamo</h2>
          <p className="mt-3 max-w-2xl text-white/75">Un originador hipotecario te muestra su producto. KalificaRD no tiene producto de crédito que colocar: tiene tu capacidad, tus documentos y la evidencia pública de cada banco.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map(([t, d]) => (
              <article key={t} className="rounded-2xl border border-white/12 bg-white/5 p-6">
                <h3 className="font-bold text-amberbrand">{t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/80">{d}</p>
              </article>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white/5 p-7">
            <div>
              <p className="font-display text-2xl font-bold">¿Eres inmobiliaria?</p>
              <p className="mt-1 max-w-xl text-white/75">Panel multiempresa: expedientes, roles, documentos con consentimiento y auditoría. Cada agencia ve solo lo suyo.</p>
            </div>
            <Link href="/panel" className="btn-primary !bg-amberbrand !text-ink hover:!bg-amberbrand/90">Ver el panel</Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="bg-white">
        <div className="mx-auto max-w-4xl scroll-mt-24 px-4 py-16">
          <h2 className="font-display text-3xl font-bold tracking-tight">Preguntas frecuentes</h2>
          <div className="mt-8 divide-y divide-mist">
            {FAQS.map(([q, a]) => (
              <details key={q} className="group py-5">
                <summary className="flex cursor-pointer items-center justify-between gap-4 font-bold">{q}<span className="shrink-0 text-lagoon transition group-open:rotate-45">+</span></summary>
                <p className="mt-3 leading-relaxed text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="rounded-3xl bg-ink p-8 text-center text-white sm:p-12">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Da el primer paso con tus números claros</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/75">Precalificación gratuita, ≈5 minutos, sin buró en la calculadora y sin obligación.</p>
          <Link href="/precalificar" className="btn-primary mt-7 !bg-amberbrand !text-ink hover:!bg-amberbrand/90">Comenzar mi precalificación gratis</Link>
          <p className="mx-auto mt-6 max-w-2xl text-xs leading-relaxed text-white/45">
            Divulgación: la precalificación de KalificaRD es informativa y preliminar, basada en la información proporcionada. No es aprobación de préstamo,
            compromiso de financiamiento ni garantía de tasas. La aprobación final, sus condiciones y tasas dependen de cada entidad financiera, de la verificación
            de ingresos y activos, del historial crediticio, de la tasación de la propiedad y de sus políticas vigentes.
          </p>
        </div>
      </section>
    </main>
  );
}
