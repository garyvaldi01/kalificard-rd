import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/session';

export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  return NextResponse.json({ user }, { status: user ? 200 : 401 });
}
