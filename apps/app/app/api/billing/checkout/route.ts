import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/server/session';
import { computeEntitlement } from '@/server/entitlement';
import { ensureCustomer, getStripe, priceFor, type Plan } from '@/server/stripe';

export const dynamic = 'force-dynamic';

/** Stripe exige une fin d'essai à plus de 48 h ; marge d'une heure. */
const MIN_TRIAL_MS = 49 * 3600_000;

/** Crée une session Stripe Checkout (abonnement mensuel ou annuel). Pendant l'essai : 1er prélèvement à la fin de l'essai. */
export async function POST(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'Paiement non configuré' }, { status: 503 });
  const { plan, offer } = (await req.json().catch(() => ({}))) as { plan?: 'monthly' | 'yearly'; offer?: 'app' | 'site' };
  if (plan !== 'monthly' && plan !== 'yearly') return NextResponse.json({ error: 'Formule inconnue' }, { status: 400 });
  // Offre site & boutique (docs/17_SITE_BOUTIQUE.md §2) : prix orfesync_site_monthly / orfesync_site_yearly.
  const priceKey: Plan = offer === 'site' ? (plan === 'monthly' ? 'site_monthly' : 'site_yearly') : plan;
  const app = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  try {
    const ent = await computeEntitlement(u.id, new Date(u.createdAt));
    if (ent.status === 'suspended') return NextResponse.json({ error: 'Compte suspendu : contactez-nous en répondant à un de nos e-mails.' }, { status: 403 });
    const customer = await ensureCustomer(stripe, u);
    // Un seul abonnement par compte : jamais de double prélèvement (ex. paiement en échec puis nouvelle formule).
    const subs = await stripe.subscriptions.list({ customer, status: 'all', limit: 20 });
    if (subs.data.some((x) => ['active', 'trialing', 'past_due', 'unpaid'].includes(x.status))) {
      return NextResponse.json({ error: 'Vous avez déjà un abonnement : gérez-le avec « Gérer mon abonnement, ma carte et mes factures ».' }, { status: 409 });
    }
    const trialEnd = ent.status === 'trialing' ? new Date(ent.trialEndsAt).getTime() : 0;
    const keepTrial = trialEnd - Date.now() > MIN_TRIAL_MS;
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      line_items: [{ price: await priceFor(stripe, priceKey), quantity: 1 }],
      locale: 'fr',
      allow_promotion_codes: true,
      billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      tax_id_collection: { enabled: true },
      ...(process.env.STRIPE_TAX === '1' ? { automatic_tax: { enabled: true } } : {}),
      subscription_data: {
        metadata: { userId: u.id },
        // Les jours d'essai restants sont conservés : le 1er prélèvement a lieu à la fin de l'essai.
        ...(keepTrial ? { trial_end: Math.floor(trialEnd / 1000) } : {}),
      },
      ...(keepTrial ? { custom_text: { submit: { message: `Aucun prélèvement aujourd’hui : le premier aura lieu à la fin de votre essai, le ${new Date(trialEnd).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })}.` } } } : {}),
      metadata: { userId: u.id },
      success_url: offer === 'site' ? `${app}/site?paiement=ok` : `${app}/reglages?onglet=abonnement&paiement=ok`,
      cancel_url: `${app}/reglages?onglet=abonnement`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error('[billing checkout]', e);
    return NextResponse.json({ error: 'La page de paiement n’a pas pu s’ouvrir. Réessayez dans un instant.' }, { status: 500 });
  }
}
