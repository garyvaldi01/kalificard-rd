import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'KalificaRD — Precalificación inmobiliaria en República Dominicana',
  description: 'Conoce tu capacidad de compra en RD antes de hablar con un banco. Precalificación independiente, transparente y sin impacto crediticio.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-DO">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        <header className="no-print sticky top-0 z-40 border-b border-mist bg-paper/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2.5" aria-label="KalificaRD inicio">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-ink font-display text-lg font-bold text-amberbrand">K</span>
              <span className="leading-none">
                <span className="block font-display text-[19px] font-bold tracking-tight">Kalifica<span className="text-lagoon">RD</span></span>
                <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Precalificación inmobiliaria</span>
              </span>
            </Link>
            <nav className="hidden items-center gap-6 text-sm font-bold text-inksoft md:flex" aria-label="Principal">
              <Link className="hover:text-lagoon" href="/#como-funciona">Cómo funciona</Link>
              <Link className="hover:text-lagoon" href="/simulador">Simulador</Link>
              <Link className="hover:text-lagoon" href="/#faq">Preguntas frecuentes</Link>
              <Link className="hover:text-lagoon" href="/panel">Panel inmobiliarias</Link>
            </nav>
            <div className="flex items-center gap-2">
              <Link href="/panel" className="btn-ghost hidden !py-2 text-sm sm:inline-flex">Acceder</Link>
              <Link href="/precalificar" className="btn-primary !px-5 !py-2.5 text-sm">Comenzar</Link>
            </div>
          </div>
        </header>
        {children}
        <footer className="no-print mt-16 border-t border-mist bg-ink text-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
            <div>
              <p className="font-display text-xl font-bold">Kalifica<span className="text-amberbrand">RD</span></p>
              <p className="mt-2 text-sm text-white/70">Precalificación inmobiliaria independiente para República Dominicana — vivas donde vivas.</p>
            </div>
            <nav className="text-sm text-white/80" aria-label="Producto">
              <p className="mb-2 font-bold text-white">Producto</p>
              <Link className="block py-1 hover:text-amberbrand" href="/precalificar">Comenzar precalificación</Link>
              <Link className="block py-1 hover:text-amberbrand" href="/simulador">Simulador de capacidad</Link>
              <Link className="block py-1 hover:text-amberbrand" href="/panel">Panel para inmobiliarias</Link>
            </nav>
            <nav className="text-sm text-white/80" aria-label="Legal">
              <p className="mb-2 font-bold text-white">Legal</p>
              <Link className="block py-1 hover:text-amberbrand" href="/legal#privacidad">Política de privacidad</Link>
              <Link className="block py-1 hover:text-amberbrand" href="/legal#terminos">Términos y condiciones</Link>
              <Link className="block py-1 hover:text-amberbrand" href="/legal#cookies">Cookies y consentimiento</Link>
            </nav>
            <div className="text-sm text-white/80">
              <p className="mb-2 font-bold text-white">Contacto</p>
              <p>hola@kalificard.com</p>
              <p className="mt-2 text-white/60">Santo Domingo, República Dominicana</p>
            </div>
          </div>
          <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/50">
            KalificaRD es independiente de las entidades bancarias. La precalificación no constituye aprobación ni oferta de financiamiento.
          </div>
        </footer>
      </body>
    </html>
  );
}
