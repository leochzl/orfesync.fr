import { NextResponse, type NextRequest } from 'next/server';
import { listSiteOrders, toSiteOrder } from '@orfesync/db-server/site';
import { siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/** Commandes de la boutique : ?pending=1 → payées non encore intégrées dans l'app ; sinon les 200 dernières. */
export async function GET(req: NextRequest) {
  // L'offre peut avoir pris fin : les commandes déjà payées restent récupérables.
  const a = await siteAuth(req, false);
  if ('error' in a) return a.error;
  const rows = await listSiteOrders(a.db, a.user.id, { pending: req.nextUrl.searchParams.get('pending') === '1' });
  return NextResponse.json({ orders: rows.map(toSiteOrder) }, { headers: { 'cache-control': 'no-store' } });
}
