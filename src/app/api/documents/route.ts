import { NextRequest, NextResponse } from 'next/server';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

/**
 * Subida de documentos a almacenamiento PRIVADO (fuera de /public).
 * Validación: extensión + content-type + tamaño (máx 10 MB).
 * Un documento cargado se registra como RECIBIDO, nunca como auténtico.
 * En producción: bucket privado cifrado con acceso temporal por API (ARCHITECTURE ADR-006).
 */
const ALLOWED = new Map([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
]);

export async function POST(req: NextRequest) {
  const { checkLimit, clientIp } = await import('@/lib/server/ratelimit');
  const limit = checkLimit(`doc-upload:${clientIp(req)}`, 30, 60 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ error: 'Demasiadas subidas. Intenta más tarde.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const code = String(form?.get('code') ?? 'DOC');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Falta el archivo' }, { status: 400 });
  const ext = ALLOWED.get(file.type);
  if (!ext) return NextResponse.json({ error: 'Formato no permitido. Sube PDF, JPG o PNG.' }, { status: 415 });
  if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: 'El archivo supera 10 MB.' }, { status: 413 });
  if (file.size === 0) return NextResponse.json({ error: 'Archivo vacío.' }, { status: 422 });

  const dir = process.env.DOCUMENTS_DIR ?? './private-documents';
  const safeCode = code.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'DOC';
  const storedName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeCode}${ext}`;
  await mkdir(dir, { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, storedName), buf);
  return NextResponse.json({
    ok: true,
    code: safeCode,
    storedName,
    size: file.size,
    status: 'RECIBIDO — pendiente de revisión humana (la carga no acredita autenticidad)',
    receivedAt: new Date().toISOString(),
  });
}
