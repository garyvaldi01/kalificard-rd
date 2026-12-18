import { NextRequest, NextResponse } from 'next/server';
import { clientIp } from '@/lib/server/ratelimit';

// TEMPORAL — diagnóstico de X-Forwarded-For en Render. Se elimina tras la prueba.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  return NextResponse.json({
    xff: req.headers.get('x-forwarded-for'),
    ip: clientIp(req),
    trustProxy: process.env.TRUST_PROXY,
    host: req.headers.get('host'),
  });
}
