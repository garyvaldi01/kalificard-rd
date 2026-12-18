import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken, SESSION_COOKIE } from '@/lib/server/auth';

export async function GET(req: NextRequest) {
  const user = verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  return NextResponse.json({ user }, { status: user ? 200 : 401 });
}
