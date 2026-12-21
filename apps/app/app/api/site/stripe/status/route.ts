import { NextResponse, type NextRequest } from 'next/server';
import { getSiteByUser } from '@orfesync/db-server/site';
import { getStripe, refreshAccount, siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/** État du compte Stripe de l'atelier, relu chez Stripe. */
export async function GET(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const stripe = getStripe();
  if (!stripe || !s.stripeAccountId) return NextResponse.json({ connected: !!s.stripeAccountId, chargesEnabled: s.stripeChargesEnabled, detailsSubmitted: s.stripeDetailsSubmitted });
  try {
    return NextResponse.json(await refreshAccount(stripe, a.db, s));
  } catch (e) {
    console.error('[site stripe status]', e);
    return NextResponse.json({ connected: true, chargesEnabled: s.stripeChargesEnabled, detailsSubmitted: s.stripeDetailsSubmitted });
  }
}
