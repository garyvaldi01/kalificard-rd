import Link from 'next/link';
import Simulator from '@/components/Simulator';

export default function SimuladorPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-4xl font-bold tracking-tight">Simulador de capacidad</h1>
      <p className="mt-3 max-w-2xl text-slate-600">Anónimo, sin registro y sin impacto crediticio. La tasa es un escenario tuyo, no una oferta bancaria.</p>
      <div className="mt-8 rounded-3xl border border-mist bg-white p-5 shadow-card sm:p-8">
        <Simulator />
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-ink p-7 text-white">
        <p className="max-w-xl font-display text-xl font-bold">¿Quieres el expediente completo con checklist documental por perfil y comparación multibanco?</p>
        <Link href="/precalificar" className="btn-primary !bg-amberbrand !text-ink hover:!bg-amberbrand/90">Comenzar precalificación</Link>
      </div>
    </main>
  );
}
