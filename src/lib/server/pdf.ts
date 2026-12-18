import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Expediente } from '../types';
import { fmtMoney } from '../money';
import { baseDocumentChecklist } from '../financial/profiles';

const INK = rgb(0.039, 0.122, 0.2);
const LAGOON = rgb(0.055, 0.486, 0.482);
const AMBER = rgb(0.914, 0.639, 0.129);
const GREY = rgb(0.38, 0.44, 0.5);
const LIGHT = rgb(0.95, 0.97, 0.97);

export const DISCLAIMER = 'Esta evaluación es preliminar, se basa en la información proporcionada y no constituye aprobación, oferta ni compromiso de financiamiento de ninguna entidad bancaria.';

/**
 * PDF binario determinista desde el snapshot del servidor (pdf-lib, sin red).
 * Mismo contenido que la hoja imprimible /informe (fuente única: el expediente).
 */
export async function buildInformePdf(exp: Expediente): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`KalificaRD — Informe ${exp.code}`);
  doc.setAuthor('KalificaRD');
  doc.setCreator('KalificaRD motor determinista v0.1.0');
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595;
  const H = 842;
  const M = 48;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  let pageNum = 1;

  const newPage = () => { page = doc.addPage([W, H]); pageNum += 1; y = H - M; footer(pageNum); };
  const ensure = (h: number) => { if (y - h < M + 24) newPage(); };
  const footer = (n: number) => {
    page.drawText(`KalificaRD · Expediente ${exp.code} · Página ${n}`, { x: M, y: 28, size: 8, font: regular, color: GREY });
  };

  function wrap(text: string, font: PDFFont, size: number, maxW: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const trial = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(trial, size) <= maxW || !current) current = trial;
      else { lines.push(current); current = w; }
    }
    if (current) lines.push(current);
    return lines;
  }

  function text(str: string, font: PDFFont, size: number, color = INK, gap = 6) {
    for (const line of wrap(str, font, size, W - 2 * M)) {
      ensure(size + gap);
      page.drawText(line, { x: M, y, size, font, color });
      y -= size + gap;
    }
  }

  function row(k: string, v: string) {
    ensure(20);
    page.drawText(k, { x: M, y, size: 11, font: regular, color: GREY });
    const vw = bold.widthOfTextAtSize(v, 11);
    page.drawText(v, { x: W - M - vw, y, size: 11, font: bold, color: INK });
    y -= 6;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: rgb(0.89, 0.92, 0.93) });
    y -= 16;
  }

  function heading(str: string) {
    ensure(34);
    y -= 8;
    text(str, bold, 14, INK, 8);
    y -= 2;
  }

  // Portada / encabezado
  page.drawRectangle({ x: 0, y: H - 92, width: W, height: 92, color: INK });
  page.drawText('KalificaRD', { x: M, y: H - 52, size: 26, font: bold, color: rgb(1, 1, 1) });
  page.drawText('Informe de precalificación preliminar', { x: M, y: H - 74, size: 11, font: regular, color: AMBER });
  page.drawText(exp.code, { x: W - M - bold.widthOfTextAtSize(exp.code, 13), y: H - 52, size: 13, font: bold, color: rgb(1, 1, 1) });
  page.drawText(new Date(exp.createdAt).toLocaleDateString('es-DO'), { x: W - M - regular.widthOfTextAtSize(new Date(exp.createdAt).toLocaleDateString('es-DO'), 10), y: H - 72, size: 10, font: regular, color: rgb(0.85, 0.88, 0.9) });
  y = H - 92 - 30;
  footer(1);

  // Disclaimer en caja
  const ph = 44;
  ensure(ph + 12);
  page.drawRectangle({ x: M, y: y - ph, width: W - 2 * M, height: ph, color: LIGHT });
  page.drawRectangle({ x: M, y: y - ph, width: 4, height: ph, color: AMBER });
  let dy = y - 18;
  for (const line of wrap(DISCLAIMER, regular, 10, W - 2 * M - 24)) {
    page.drawText(line, { x: M + 12, y: dy, size: 10, font: regular, color: INK });
    dy -= 14;
  }
  y -= ph + 18;

  const d = exp.data;
  const r = exp.resultSnapshot as {
    totalMonthlyIncome: number; monthlyObligations: number; dti: number | null;
    usableCapital: number; cashPurchaseCapacity: number | null;
    financed: { loanAmount: number; monthlyPayment: number } | null;
    warnings: string[];
  } | null;
  const cur = d.incomeCurrency || 'DOP';

  heading('Perfil del comprador');
  row('Nombre', d.fullName || '—');
  row('Residencia', `${d.residency} (${d.country || '—'})`);
  row('Actividad', d.activity);
  row('Modalidad', d.modality === 'cash' ? 'De contado' : d.modality === 'financed' ? 'Con financiamiento' : 'Por decidir');

  heading(`Capacidad estimada (${cur})`);
  if (r) {
    row('Ingreso mensual total declarado', fmtMoney(r.totalMonthlyIncome, cur));
    row('Obligaciones mensuales declaradas', fmtMoney(r.monthlyObligations, cur));
    row('Relación deuda-ingreso (DTI)', r.dti == null ? 'No calculable' : `${r.dti}%`);
    row('Capital usable (tras reserva)', fmtMoney(r.usableCapital, cur));
    row('Precio objetivo', d.propertyPrice ? fmtMoney(Number(d.propertyPrice), cur) : '—');
    row('Monto a financiar (escenario)', r.financed ? fmtMoney(r.financed.loanAmount, cur) : '—');
    row('Cuota mensual estimada del escenario', r.financed ? `${fmtMoney(r.financed.monthlyPayment, cur)}/mes` : '—');
    row('Capacidad de compra de contado estimada', r.cashPurchaseCapacity != null ? fmtMoney(r.cashPurchaseCapacity, cur) : '—');
    for (const w of r.warnings ?? []) text(`Advertencia: ${w}`, bold, 10, rgb(0.62, 0.32, 0.05));
  } else {
    text('Sin snapshot de cálculo en este expediente.', regular, 11);
  }

  heading('Documentación');
  text(`Recibidos (${d.documents.length}):`, bold, 11, LAGOON);
  if (d.documents.length) for (const x of d.documents) text(`- ${x.label} — ${x.fileName ?? 'archivo'} (recibido, pendiente de revisión)`, regular, 10);
  else text('Ninguno todavía.', regular, 10, GREY);
  const pending = baseDocumentChecklist({ residency: d.residency as never, activity: d.activity as never, modality: d.modality })
    .filter(req => req.required && !d.documents.some(x => x.code === req.code));
  text(`Pendientes obligatorios (${pending.length}):`, bold, 11, rgb(0.62, 0.32, 0.05));
  if (pending.length) for (const x of pending) text(`- ${x.label} — ${x.reason}`, regular, 10);
  else text('Ninguno.', regular, 10, GREY);

  heading('Próximos pasos');
  [
    '1. Completa los documentos pendientes según tu perfil.',
    '2. Comparte este informe solo con las entidades que tú autorices.',
    '3. El banco evaluará tu expediente con sus propias políticas: esta precalificación no sustituye esa evaluación.',
    '4. Si tus ingresos, deudas o capital cambian, actualiza tu expediente.',
  ].forEach(s => text(s, regular, 11));

  heading('Trazabilidad');
  text(`Motor determinista KalificaRD v0.1.0. Expediente creado: ${exp.createdAt}. Estado: ${exp.status}.`, regular, 9, GREY);
  if (exp.consentRecord) text(`Consentimiento registrado: ${exp.consentRecord.textVersion} · ${exp.consentRecord.at} · canal ${exp.consentRecord.channel} · compartir autorizado: ${exp.consentRecord.shareConsent ? 'sí' : 'no'}.`, regular, 9, GREY);
  text('KalificaRD es independiente de las entidades bancarias. Tus datos se tratan conforme a la Ley 172-13; derechos ARCO: hola@kalificard.com.', regular, 9, GREY);

  return doc.save();
}
