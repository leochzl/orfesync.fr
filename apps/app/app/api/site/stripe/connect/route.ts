import { NextResponse, type NextRequest } from 'next/server';
import { getSiteByUser } from '@orfesync/db-server/site';
import { ensureConnectedAccount, getStripe, onboardingLink, siteAuth } from '@/server/site';
import { publicOrigin } from '@/server/public-origin';

export const dynamic = 'force-dynamic';

/** Compte Stripe de l'atelier (créé si besoin) + lien d'activation hébergé par Stripe. */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'Paiement non configuré sur le serveur.' }, { status: 503 });
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  try {
    const account = await ensureConnectedAccount(stripe, a.db, s, a.user);
    const url = await onboardingLink(stripe, account, publicOrigin(req));
    return NextResponse.json({ url });
  } catch (e) {
    console.error('[site stripe connect]', e);
    const msg = (e as { message?: string }).message ?? '';
    return NextResponse.json({ error: /connect/i.test(msg) ? 'Stripe Connect n’est pas encore activé sur le compte OrfèSync : l’équipe doit l’activer.' : 'Stripe n’a pas pu ouvrir l’activation. Réessayez dans un instant.' }, { status: 502 });
  }
}
