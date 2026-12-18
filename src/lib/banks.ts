import type { BankRuleSet } from './financial/profiles';

/**
 * Registro multibanco — SOLO datos leídos en fuente oficial el 2026-12-18
 * (ver BANK_REQUIREMENTS_MATRIX.md). Lo no leído = null + NO DISPONIBLE.
 * Popular, Banreservas, Caribe y Cibao devolvieron 403/Incapsula: ND honesto,
 * nunca rellenar con memoria. Fecha de consulta: 2026-12-18.
 */
export const BANKS: BankRuleSet[] = [
  {
    bankId: 'apap', bankName: 'APAP',
    maxFinancingPct: 90,
    sourceUrl: 'https://www.apap.com.do/productos/prestamos-hipotecarios-experto-hipotecario/',
    sourceStatus: 'VERIFICADA',
  },
  { bankId: 'popular', bankName: 'Banco Popular Dominicano', maxFinancingPct: null, sourceUrl: 'https://www.popularenlinea.com/personas', sourceStatus: 'NO DISPONIBLE' },
  { bankId: 'banreservas', bankName: 'Banreservas', maxFinancingPct: null, sourceUrl: 'https://www.banreservas.com.do/', sourceStatus: 'NO DISPONIBLE' },
  {
    bankId: 'bhd', bankName: 'Banco BHD',
    maxFinancingPct: 80,
    sourceUrl: 'https://www.bhd.com.do/homepage-personal/prestamos/prestamos-hipotecarios/hipotecario',
    sourceStatus: 'VERIFICADA',
  },
  { bankId: 'caribe', bankName: 'Banco Caribe', maxFinancingPct: null, sourceUrl: null, sourceStatus: 'NO DISPONIBLE' },
  {
    bankId: 'banesco', bankName: 'Banesco',
    // 90% dominicanos (incl. residentes US/España/Canadá); 65% extranjeros en US$
    maxFinancingPct: 90,
    sourceUrl: 'https://www.banesco.com.do/prestamos/hipotecarios/',
    sourceStatus: 'VERIFICADA',
  },
  { bankId: 'vimenca', bankName: 'Banco Vimenca', maxFinancingPct: null, sourceUrl: 'https://www.bancovimenca.com/persona/prestamos/hipotecarios', sourceStatus: 'PENDIENTE DE CONFIRMACIÓN' },
  {
    bankId: 'scotiabank', bankName: 'Scotiabank RD',
    maxFinancingPct: 90,
    sourceUrl: 'https://do.scotiabank.com/banca-personal/prestamos/prestamos-hipotecarios.html',
    sourceStatus: 'VERIFICADA',
  },
  {
    bankId: 'acap', bankName: 'Asociación Cibao',
    maxFinancingPct: 90,
    sourceUrl: 'https://www.cibao.com.do/banca-personal/prestamos/prestamos-hipotecarios/',
    sourceStatus: 'VERIFICADA',
  },
];

export const BANK_NOTES: Record<string, string> = {
  acap: 'Publicado: hasta 90% del valor de tasación, plazos hasta 40 años. Tasa nominal % no publicada en la ficha (remite a tarifario): no se muestra ninguna.',
  apap: 'Publicado: hasta 90% y plazo hasta 40 años. Tasa desde 12.50% nominal (vigencia marcada PENDIENTE por inconsistencia interna del tarifario).',
  bhd: 'Publicado: 80% hasta RD$15MM; 70% sobre RD$15MM; ≤50% en zonas turísticas desarrolladas. Extranjero: fiador solidario o RNC/DGII según producto. Diáspora USA/PR: Income Tax + crédito internacional. USD solo a quien genera divisas.',
  banesco: 'Publicado: 90% para dominicanos (incl. residentes US/España/Canadá) y 65% en US$ para extranjeros residentes en esos países. Si eres extranjero, aplica el 65%, no el 90%.',
  vimenca: 'Programa Diáspora publicado: hasta 80% y 20 años para cliente dominicano y extranjero residente en US/Canadá. El % de la vía general no está publicado: por eso figura pendiente.',
  scotiabank: 'Publicado: hasta 90% del menor entre precio y tasación, hasta 30 años.',
};
