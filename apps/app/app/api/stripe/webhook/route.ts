import { NextResponse, type NextRequest } from 'next/server';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { notify } from '@orfesync/auth/notify';
import { customerIdOf, getStripe, syncCustomer } from '@/server/stripe';

export const dynamic = 'force-dynamic';

/** Secrets acceptés (séparés par des virgules) : endpoint de prod + `stripe listen` en local. */
const secrets = () => (process.env.STRIPE_WEBHOOK_SECRET ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('whsec_'));

/** Webhook Stripe — signature vérifiée sur le corps BRUT. Renvoie 500 en cas d'échec pour que Stripe réessaie. */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const keys = secrets();
  if (!stripe || !keys.length) return NextResponse.json({ error: 'webhook non configuré' }, { status: 503 });
  const body = await req.text();
  const sig = req.headers.get('stripe-signature') ?? '';
  let event: Stripe.Event | null = null;
  for (const secret of keys) {
    try {
      event = await stripe.webhooks.constructEventAsync(body, sig, secret, undefined, Stripe.createSubtleCryptoProvider());
      break;
    } catch { /* secret suivant */ }
  }
  if (!event) return NextResponse.json({ error: 'signature invalide' }, { status: 400 });
  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        // On relit TOUS les abonnements du client : l'ordre d'arrivée des événements n'a plus d'importance.
        const customerId = customerIdOf((event.data.object as { customer?: string | Stripe.Customer | null }).customer);
        if (customerId) await syncCustomer(stripe, customerId);
        if (event.type === 'invoice.payment_failed') await notifyPaymentFailed(event.data.object).catch((e) => console.error('[stripe webhook] notify', e));
        break;
      }
    }
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error('[stripe webhook]', event.type, e);
    return NextResponse.json({ error: 'traitement impossible' }, { status: 500 });
  }
}

/** Paiement échoué → e-mail `payment_failed` (une seule fois par facture, même si Stripe réessaie). */
async function notifyPaymentFailed(inv: Stripe.Invoice) {
  const customerId = customerIdOf(inv.customer);
  if (!customerId || !inv.id || !process.env.DATABASE_URL) return;
  const db = createDb(process.env.DATABASE_URL);
  const [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.stripeCustomerId, customerId)).limit(1);
  if (u) await notify(db, u.id, 'payment_failed', {}, { dedupeKey: `payfail:${inv.id}` });
}
