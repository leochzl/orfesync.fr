import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/server/session';
import { ensureCustomer, getStripe, portalConfiguration } from '@/server/stripe';

export const dynamic = 'force-dynamic';

/** Portail client Stripe (configuration OrfèSync) : carte, factures, changement de formule, résiliation. */
export async function POST(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'Paiement non configuré' }, { status: 503 });
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: await ensureCustomer(stripe, u),
      configuration: await portalConfiguration(stripe),
      locale: 'fr',
      return_url: `${process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin}/reglages?onglet=abonnement&retour=portail`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error('[billing portal]', e);
    return NextResponse.json({ error: 'Le portail d’abonnement est momentanément indisponible. Réessayez dans un instant.' }, { status: 500 });
  }
}
