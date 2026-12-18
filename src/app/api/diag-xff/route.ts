import { NextRequest, NextResponse } from 'next/server';
import { clientIp } from '@/lib/server/ratelimit';

// TEMPORAL — diagnóstico de cabeceras de proxy en Render. Se elimina tras la prueba.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  return NextResponse.json({
    xff: req.headers.get('x-forwarded-for'),
    cfConnectingIp: req.headers.get('cf-connecting-ip'),
    trueClientIp: req.headers.get('true-client-ip'),
    xRealIp: req.headers.get('x-real-ip'),
    cfRay: req.headers.get('cf-ray'),
    ip: clientIp(req),
    trustProxy: process.env.TRUST_PROXY,
  });
}
