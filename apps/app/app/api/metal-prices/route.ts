import { NextResponse, type NextRequest } from 'next/server';
import { createDb } from '@orfesync/db-server';
import { getSessionUserId } from '@/server/auth-session';
import { latestPrices } from '@/server/metal-prices';

export const dynamic = 'force-dynamic';

/** Derniers cours des métaux (centimes par gramme de fin). L'app les garde en cache pour le hors-ligne. */
export async function GET(req: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.json({ prices: [] });
  if (!(await getSessionUserId(req))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const prices = await latestPrices(createDb(process.env.DATABASE_URL)).catch(() => []);
  return NextResponse.json({ prices }, { headers: { 'cache-control': 'private, max-age=600' } });
}
