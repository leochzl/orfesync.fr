import { NextResponse, type NextRequest } from 'next/server';
import Stripe from 'stripe';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { nextOrderNumber, toSiteOrder } from '@orfesync/db-server/site';
import { getStripe, sendOrderEmails } from '@/server/site';

export const dynamic = 'force-dynamic';

/** Secrets acceptés (séparés par des virgules) : endpoint Connect de prod + `stripe listen --forward-connect-to` en local. */
const secrets = () => (process.env.STRIPE_CONNECT_WEBHOOK_SECRET ?? '').split(',').map((s) => s.trim()).filter((s) => s.startsWith('whsec_'));

type Addr = Stripe.Address | null | undefined;
const address = (name: string | null | undefined, a: Addr) => (a ? { name: name ?? undefined, line1: a.line1 ?? undefined, line2: a.line2 ?? undefined, postalCode: a.postal_code ?? undefined, city: a.city ?? undefined, country: a.country ?? undefined } : null);

/**
 * Webhook des comptes connectés (boutiques des ateliers, docs/17_SITE_BOUTIQUE.md §6) : paiement → commande `paid`,
 * numéro de commande (pris ici seulement : pas de trou pour les paniers abandonnés) + e-mails ; session expirée → réservation levée ; remboursement total → `refunded` ; état du compte → site.
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  const keys = secrets();
  if (!stripe || !keys.length || !process.env.DATABASE_URL) return NextResponse.json({ error: 'webhook non configuré' }, { status: 503 });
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
  const db = createDb(process.env.DATABASE_URL);
  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const cs = event.data.object;
        const orderId = cs.metadata?.orderId;
        if (!orderId || cs.payment_status !== 'paid') break;
        const ship = (cs as unknown as { collected_information?: { shipping_details?: { name?: string; address?: Addr } }; shipping_details?: { name?: string; address?: Addr } }).collected_information?.shipping_details
          ?? (cs as unknown as { shipping_details?: { name?: string; address?: Addr } }).shipping_details;
        const d = cs.customer_details;
        const [current] = await db.select({ siteId: schema.siteOrder.siteId, number: schema.siteOrder.number, status: schema.siteOrder.status })
          .from(schema.siteOrder).where(eq(schema.siteOrder.id, orderId));
        if (!current || (current.status !== 'pending' && current.status !== 'expired')) break; // déjà traitée (rejeu)
        const number = current.number ?? (await nextOrderNumber(db, current.siteId));
        const [row] = await db.update(schema.siteOrder).set({
          status: 'paid',
          number: sql`coalesce(${schema.siteOrder.number}, ${number})`,
          paidAt: new Date(),
          stripePaymentIntentId: typeof cs.payment_intent === 'string' ? cs.payment_intent : cs.payment_intent?.id ?? null,
          customer: { email: d?.email ?? undefined, name: d?.name ?? ship?.name ?? undefined, phone: d?.phone ?? undefined },
          address: address(ship?.name ?? d?.name, ship?.address ?? null),
          // Montant réellement payé (taxes Stripe éventuelles comprises)
          ...(typeof cs.amount_total === 'number' ? { totalCents: cs.amount_total } : {}),
          updatedAt: new Date(),
        }).where(and(eq(schema.siteOrder.id, orderId), inArray(schema.siteOrder.status, ['pending', 'expired']))).returning();
        if (row) {
          const [site] = await db.select().from(schema.site).where(eq(schema.site.id, row.siteId));
          if (site) await sendOrderEmails(db, site, toSiteOrder(row));
        }
        break;
      }
      case 'checkout.session.expired': {
        const orderId = event.data.object.metadata?.orderId;
        if (orderId) await db.update(schema.siteOrder).set({ status: 'expired', updatedAt: new Date() }).where(and(eq(schema.siteOrder.id, orderId), eq(schema.siteOrder.status, 'pending')));
        break;
      }
      case 'charge.refunded': {
        const ch = event.data.object;
        const pi = typeof ch.payment_intent === 'string' ? ch.payment_intent : ch.payment_intent?.id;
        if (pi && ch.refunded) await db.update(schema.siteOrder).set({ status: 'refunded', updatedAt: new Date() }).where(and(eq(schema.siteOrder.stripePaymentIntentId, pi), inArray(schema.siteOrder.status, ['paid', 'shipped'])));
        break;
      }
      case 'account.updated': {
        const acct = event.data.object;
        await db.update(schema.site).set({ stripeChargesEnabled: !!acct.charges_enabled, stripeDetailsSubmitted: !!acct.details_submitted, updatedAt: new Date() }).where(eq(schema.site.stripeAccountId, acct.id));
        break;
      }
    }
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error('[stripe connect webhook]', event.type, e);
    return NextResponse.json({ error: 'traitement impossible' }, { status: 500 });
  }
}
