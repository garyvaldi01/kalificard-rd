import { NextResponse } from 'next/server';
import { pingDatabase } from '@/lib/server/db';

/**
 * Healthcheck para el host (Render/Railway/Docker/VPS).
 * No expone secretos ni datos de clientes: solo estado y backend.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await pingDatabase();
  const body = {
    ok: db.ok,
    service: 'kalificard',
    backend: db.backend,
    time: new Date().toISOString(),
  };
  return NextResponse.json(body, {
    status: db.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
