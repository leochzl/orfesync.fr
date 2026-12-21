import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSiteByUser, siteCatalog, siteSettings } from '@orfesync/db-server/site';
import { goLiveBlockers } from '@orfesync/site-kit';
import { getStripe, mySite, refreshAccount, siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/** Mise en ligne / hors ligne : { status }. En ligne seulement sans blocage (paiement actif, légal, catalogue, livraison). */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  let s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const { status } = (await req.json().catch(() => ({}))) as { status?: string };
  if (status !== 'live' && status !== 'paused' && status !== 'draft') return NextResponse.json({ error: 'État inconnu.' }, { status: 400 });
  if (status === 'live') {
    const stripe = getStripe();
    if (stripe && s.stripeAccountId) await refreshAccount(stripe, a.db, s).catch(() => null);
    s = (await getSiteByUser(a.db, a.user.id))!;
    const blockers = goLiveBlockers({ chargesEnabled: s.stripeChargesEnabled, settings: siteSettings(s), catalog: siteCatalog(s) });
    if (blockers.length) return NextResponse.json({ error: 'Le site ne peut pas encore être mis en ligne.', blockers }, { status: 409 });
  }
  await a.db.update(schema.site).set({ status, ...(status === 'live' && !s.liveAt ? { liveAt: new Date() } : {}), updatedAt: new Date() }).where(eq(schema.site.id, s.id));
  return NextResponse.json({ site: await mySite(a.db, (await getSiteByUser(a.db, a.user.id))!) });
}
