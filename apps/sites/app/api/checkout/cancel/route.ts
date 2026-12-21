/**
 * POST /api/checkout/cancel `{ orderId }` → `{ ok }` : retour depuis Stripe sans payer (`cancel_url` = `/panier?annule={id}`).
 * Ferme la session Stripe (un onglet resté ouvert ne peut plus payer) puis passe la commande en `expired` : les pièces
 * sont libérées tout de suite, la ligne est purgée par le cron. Commande déjà payée ou session terminée : rien ne change.
 */
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { and, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { siteFromRequest, getDb } from '@/core/site';

const ok = () => NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  const ctx = await siteFromRequest(req);
  if (!ctx) return NextResponse.json({ error: 'Site introuvable.' }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { orderId?: unknown } | null;
  const orderId = typeof body?.orderId === 'string' && /^[0-9a-f-]{36}$/i.test(body.orderId) ? body.orderId : null;
  if (!orderId) return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });

  const { site } = ctx;
  const db = getDb();
  const [order] = await db.select({ status: schema.siteOrder.status, stripeSessionId: schema.siteOrder.stripeSessionId })
    .from(schema.siteOrder).where(and(eq(schema.siteOrder.id, orderId), eq(schema.siteOrder.siteId, site.id)));
  if (!order || order.status !== 'pending') return ok();

  if (order.stripeSessionId) {
    if (!process.env.STRIPE_SECRET_KEY || !site.stripeAccountId) return ok(); // la réservation expirera d'elle-même
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
    try {
      await stripe.checkout.sessions.expire(order.stripeSessionId, {}, { stripeAccount: site.stripeAccountId });
    } catch (e) {
      // Session déjà payée (autre onglet) ou déjà expirée : le webhook fait foi, on ne touche pas à la commande.
      console.warn('[checkout cancel] Stripe', site.slug, (e as Error).message);
      return ok();
    }
  }
  await db.update(schema.siteOrder).set({ status: 'expired', updatedAt: new Date() })
    .where(and(eq(schema.siteOrder.id, orderId), eq(schema.siteOrder.status, 'pending')));
  return ok();
}
