import type { Config } from 'tailwindcss';

/**
 * Identidad KalificaRD — dirección de diseño (ver AI_WORKING_AGREEMENT.md §11 del prompt maestro):
 * Banca privada caribeña contemporánea, NO plantilla SaaS genérica.
 * - Azul tinta atlántico #0A1F33 (confianza bancaria)
 * - Verde laguna #0E7C7B (crecimiento / Caribe)
 * - Ámbar dominicano #E9A331 (sol, valor; uso puntual, nunca gradientes decorativos)
 * - Papel frío #F3F6F7
 * Tipografía: Fraunces (titulares, privada-bancaria) + Manrope (producto/UI).
 */
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0A1F33',
        inksoft: '#16324D',
        lagoon: '#0E7C7B',
        lagoondeep: '#0B5F5E',
        amberbrand: '#E9A331',
        paper: '#F3F6F7',
        mist: '#E4EBEE',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Manrope', 'ui-sans-system', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(10,31,51,.06), 0 8px 24px rgba(10,31,51,.06)',
        lift: '0 2px 4px rgba(10,31,51,.08), 0 16px 40px rgba(10,31,51,.12)',
      },
    },
  },
  plugins: [],
} satisfies Config;
