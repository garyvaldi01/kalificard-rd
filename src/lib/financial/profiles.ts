/**
 * Perfiles del comprador (Fase 1/2) y matriz documental base por perfil.
 * OJO: esta matriz es la DOCUMENTACIÓN BASE de la plataforma según perfil
 * declarado. Los requisitos DOCUMENTALES DE CADA BANCO solo se activan con
 * fuente oficial verificada (BANK_REQUIREMENTS_MATRIX.md); mientras tanto
 * figuran como PENDIENTE DE CONFIRMACIÓN y no bloquean ni aprueban nada.
 */

export type ResidencyProfile =
  | 'DO_RESIDENT'        // A dominicano residente en RD
  | 'DO_US'              // B dominicano residente en EE. UU.
  | 'DO_EUROPE'          // C dominicano residente en Europa
  | 'DO_OTHER_COUNTRY'   // D dominicano residente en otro país
  | 'FOREIGN_RESIDENT_DO'// E extranjero residente en RD
  | 'FOREIGN_NON_RESIDENT'; // F extranjero no residente

export type ActivityProfile =
  | 'EMPLOYEE'           // G asalariado
  | 'SELF_EMPLOYED'      // H independiente / J profesional autónomo
  | 'BUSINESS_OWNER'     // I empresario/accionista
  | 'PENSIONER'          // K pensionado
  | 'RENTIER'            // L rentista
  | 'INVESTOR'           // M inversionista inmobiliario
  | 'SHARED_INCOME'      // N ingresos compartidos
  | 'OWN_RESOURCES';     // O recursos propios (contado)

export interface BuyerProfile {
  residency: ResidencyProfile;
  activity: ActivityProfile;
  modality: 'cash' | 'financed' | 'undecided';
}

export type DocumentCategory = 'identity' | 'employment' | 'income' | 'financial' | 'property';

export interface DocumentRequirement {
  code: string;
  label: string;
  category: DocumentCategory;
  required: boolean;
  /** Motivo visible para el usuario: transparencia (Fase 4). */
  reason: string;
  /** foreignEquivalent: se acepta equivalente del país de residencia. */
  foreignEquivalentAccepted: boolean;
}

export function baseDocumentChecklist(p: BuyerProfile): DocumentRequirement[] {
  const docs: DocumentRequirement[] = [];
  const foreign = p.residency === 'DO_US' || p.residency === 'DO_EUROPE' || p.residency === 'DO_OTHER_COUNTRY' || p.residency === 'FOREIGN_NON_RESIDENT';
  const foreignResidentDo = p.residency === 'FOREIGN_RESIDENT_DO';

  // Identidad (siempre)
  if (p.residency.startsWith('DO_')) {
    docs.push({ code: 'ID_CEDULA_OR_PASSPORT', label: 'Cédula dominicana o pasaporte dominicano', category: 'identity', required: true, reason: 'Identificación del titular del expediente.', foreignEquivalentAccepted: foreign });
  } else {
    docs.push({ code: 'ID_PASSPORT', label: 'Pasaporte vigente', category: 'identity', required: true, reason: 'Identificación del titular del expediente.', foreignEquivalentAccepted: true });
  }
  if (foreignResidentDo) docs.push({ code: 'ID_RESIDENCY_DO', label: 'Residencia dominicana', category: 'identity', required: true, reason: 'Residente en RD: acredita estatus migratorio.', foreignEquivalentAccepted: false });
  if (foreign) docs.push({ code: 'ID_FOREIGN_TAX', label: 'Identificación fiscal del país de residencia (si aplica)', category: 'identity', required: false, reason: 'Soporte de identidad/origen en el país de residencia.', foreignEquivalentAccepted: true });

  // Ingresos/empleo según actividad — nunca pedir lo irrelevante
  switch (p.activity) {
    case 'EMPLOYEE':
      docs.push({ code: 'EMP_WORK_LETTER', label: 'Carta de trabajo', category: 'employment', required: true, reason: 'Confirma empleador, posición y antigüedad.', foreignEquivalentAccepted: true });
      docs.push({ code: 'INC_PAYSLIPS', label: 'Comprobantes de nómina recientes', category: 'income', required: true, reason: 'Evidencia de ingreso estable.', foreignEquivalentAccepted: true });
      break;
    case 'SELF_EMPLOYED':
      docs.push({ code: 'INC_TAX_DECLARATIONS', label: 'Declaraciones de impuestos / ingresos recientes', category: 'income', required: true, reason: 'El independiente demuestra ingresos con historial fiscal o equivalente extranjero.', foreignEquivalentAccepted: true });
      docs.push({ code: 'INC_BANK_STATEMENTS', label: 'Estados bancarios recientes', category: 'income', required: true, reason: 'Corrobora flujo de ingresos declarado.', foreignEquivalentAccepted: true });
      break;
    case 'BUSINESS_OWNER':
      docs.push({ code: 'INC_BANK_STATEMENTS', label: 'Estados bancarios recientes', category: 'income', required: true, reason: 'Corrobora flujo de ingresos declarado.', foreignEquivalentAccepted: true });
      docs.push({ code: 'INC_TAX_DECLARATIONS', label: 'Declaraciones fiscales de la compañía y/o personales', category: 'income', required: true, reason: 'Separación entre ingreso personal y de la empresa.', foreignEquivalentAccepted: true });
      break;
    case 'PENSIONER':
      docs.push({ code: 'INC_PENSION_CERT', label: 'Certificación/estado de pensión', category: 'income', required: true, reason: 'Evidencia del ingreso pensional.', foreignEquivalentAccepted: true });
      break;
    case 'RENTIER':
      docs.push({ code: 'INC_RENT_CONTRACTS', label: 'Contratos de alquiler y evidencia de cobros', category: 'income', required: true, reason: 'Evidencia de rentas recibidas.', foreignEquivalentAccepted: true });
      docs.push({ code: 'INC_BANK_STATEMENTS', label: 'Estados bancarios recientes', category: 'income', required: true, reason: 'Corrobora flujo de rentas.', foreignEquivalentAccepted: true });
      break;
    case 'INVESTOR':
      docs.push({ code: 'INC_BANK_STATEMENTS', label: 'Estados bancarios recientes', category: 'income', required: true, reason: 'Capacidad y origen de fondos de la inversión.', foreignEquivalentAccepted: true });
      break;
    case 'SHARED_INCOME':
      docs.push({ code: 'INC_BOTH_INCOMES', label: 'Evidencia de ingresos de todos los aportantes', category: 'income', required: true, reason: 'La capacidad compartida debe ser demostrable por cada aportante.', foreignEquivalentAccepted: true });
      break;
    case 'OWN_RESOURCES':
      docs.push({ code: 'INC_BANK_STATEMENTS', label: 'Estados bancarios / evidencia de capital', category: 'income', required: true, reason: 'Evidencia del capital de contado y su origen.', foreignEquivalentAccepted: true });
      break;
  }

  docs.push({ code: 'FIN_OBLIGATIONS', label: 'Relación de obligaciones financieras mensuales', category: 'financial', required: p.modality !== 'cash', reason: 'Calcula la relación deuda-ingreso (DTI).', foreignEquivalentAccepted: false });
  docs.push({ code: 'FIN_DOWNPAYMENT', label: 'Evidencia del capital para inicial', category: 'financial', required: p.modality === 'financed', reason: 'El inicial declarado debe ser demostrable.', foreignEquivalentAccepted: true });
  docs.push({ code: 'PROP_PRICE', label: 'Precio y datos básicos de la propiedad objetivo', category: 'property', required: false, reason: 'Permite evaluar el escenario de compra (no exige título en esta etapa).', foreignEquivalentAccepted: false });

  // Deduplicar por código
  return [...new Map(docs.map(d => [d.code, d])).values()];
}

/** Estados de compatibilidad preliminar multibanco (Fase 2/3). Sin probabilidades. */
export type BankCompatibility =
  | 'MEETS_PUBLISHED_DOCUMENTARY'   // cumple requisitos documentales publicados
  | 'MEETS_PRELIMINARY_CRITERIA'    // cumple criterios preliminares configurados (con fuente)
  | 'REQUIRES_REVIEW'               // requiere revisión humana
  | 'INSUFFICIENT_INFO'             // información insuficiente
  | 'DOES_NOT_MEET_IDENTIFIED';     // no cumple un criterio identificado

export interface BankRuleSet {
  bankId: string;
  bankName: string;
  maxFinancingPct: number | null;      // null = NO DISPONIBLE (no inventar)
  sourceUrl: string | null;
  sourceStatus: 'VERIFICADA' | 'PENDIENTE DE CONFIRMACIÓN' | 'NO DISPONIBLE';
}

export function preliminaryBankCheck(rule: BankRuleSet, downPaymentPct: number | null, hasAllPublishedDocs: boolean | null): { status: BankCompatibility; notes: string[] } {
  const notes: string[] = [];
  if (rule.maxFinancingPct == null || rule.sourceStatus !== 'VERIFICADA') {
    notes.push(`${rule.bankName}: criterios no verificados en fuente oficial; no se emite juicio de compatibilidad.`);
    return { status: hasAllPublishedDocs === false ? 'INSUFFICIENT_INFO' : 'REQUIRES_REVIEW', notes };
  }
  if (downPaymentPct == null) { notes.push('Falta % de inicial para contrastar con el máximo publicado.'); return { status: 'INSUFFICIENT_INFO', notes }; }
  const loanPct = 100 - downPaymentPct;
  if (loanPct > rule.maxFinancingPct) {
    notes.push(`El financiamiento requerido (${loanPct}%) supera el máximo publicado (${rule.maxFinancingPct}%).`);
    return { status: 'DOES_NOT_MEET_IDENTIFIED', notes };
  }
  if (hasAllPublishedDocs === false) { notes.push('Criterio financiero preliminar OK; faltan documentos publicados.'); return { status: 'REQUIRES_REVIEW', notes }; }
  notes.push('Cumple el máximo de financiamiento publicado y la documentación registrada. No implica aprobación.');
  return { status: hasAllPublishedDocs ? 'MEETS_PUBLISHED_DOCUMENTARY' : 'MEETS_PRELIMINARY_CRITERIA', notes };
}
