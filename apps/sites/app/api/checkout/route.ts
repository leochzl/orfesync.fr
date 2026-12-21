/**
 * POST /api/checkout `{ lines, methodId, country?, email? }` → `{ url }` (docs/17_SITE_BOUTIQUE.md §6).
 * Recalcul complet côté serveur, commande `pending` (réservation, sans numéro), puis session Stripe Checkout en paiement
 * direct sur le compte de l'atelier (pas de commission OrfèSync). Le webhook (apps/app) passe ensuite la commande en
 * `paid` et lui donne son numéro. Retour depuis Stripe sans payer : `/panier?annule={id}` → `/api/checkout/cancel`.
 * Échec ici (pièce partie, Stripe indisponible) : `expired` (jamais montrée à l'atelier, purgée par le cron).
 */
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { and, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { RESERVATION_MINUTES, siteReservations } from '@orfesync/db-server/site';
import { siteFromRequest, getDb } from '@/core/site';
import { parseCountry, parseLines, parseMethod, quoteCart } from '@/core/quote';

const fail = (error: string, status = 409, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status });

export async function POST(req: Request) {
  const ctx = await siteFromRequest(req);
  if (!ctx) return fail('Site introuvable.', 404);
  const { site } = ctx;

  // 1. Boutique ouverte (ou aperçu valide) et paiements actifs chez Stripe.
  if (ctx.gate !== 'open') return fail('La boutique n’est pas ouverte pour le moment.');
  if (!site.row || !site.stripeAccountId || !site.stripeChargesEnabled) return fail('Le paiement en ligne n’est pas encore activé pour cette boutique. Vous pouvez écrire à l’atelier pour commander.');
  if (!process.env.STRIPE_SECRET_KEY) return fail('Le paiement en ligne est momentanément indisponible.', 503);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail('Requête invalide.', 400);
  const lines = parseLines(body.lines);
  const methodId = parseMethod(body.methodId);
  const country = parseCountry(body.country, site);
  const email = typeof body.email === 'string' && /^[^\s@]{1,100}@[^\s@]{1,100}\.[^\s@]{2,30}$/.test(body.email.trim()) ? body.email.trim() : undefined;
  if (!methodId) return fail('Choisissez un mode de livraison.');

  // 2. Recalcul complet (prix et disponibilité du serveur).
  const { totals, messages } = await quoteCart(site, { lines, methodId, country });
  if (messages.length || !totals.shipping || !totals.lines.length) return fail(messages[0] ?? 'Votre panier est vide.', 409, { messages });
  const shipping = totals.shipping;

  // 3. Commande en attente de paiement = réservation. La session Stripe dure au moins 30 min (minimum imposé par
  // Stripe, +1 min de marge réseau) ; la réservation la couvre entièrement, avec une minute de plus.
  const db = getDb();
  const nowSec = Math.floor(Date.now() / 1000);
  const stripeExpires = nowSec + Math.max(RESERVATION_MINUTES, 30) * 60 + 60;
  const orderId = crypto.randomUUID();
  await db.insert(schema.siteOrder).values({
    id: orderId,
    siteId: site.id,
    userId: site.userId,
    status: 'pending',
    lines: totals.lines,
    subtotalCents: totals.subtotalCents,
    shippingCents: totals.shippingCents,
    totalCents: totals.totalCents,
    shipping: { methodId: shipping.id, label: shipping.label, ...(shipping.pickup ? { pickup: true } : {}) },
    customer: email ? { email } : null,
    expiresAt: new Date((stripeExpires + 60) * 1000),
  });

  // Deux paniers simultanés sur la dernière pièce : on revérifie après réservation et on se retire en cas de dépassement.
  const held = new Map<string, number>();
  for (const r of await siteReservations(db, site.row)) held.set(r.variantId, (held.get(r.variantId) ?? 0) + r.qty);
  const published = new Map(site.catalog.products.flatMap((p) => p.variants.map((v) => [v.id, v.available] as const)));
  const over = totals.lines.find((l) => (published.get(l.variantId) ?? 0) - (held.get(l.variantId) ?? 0) < 0);
  if (over) {
    await db.update(schema.siteOrder).set({ status: 'expired', updatedAt: new Date() }).where(eq(schema.siteOrder.id, orderId));
    return fail(`« ${over.name} » vient de partir.`);
  }

  // 4. Session Stripe Checkout sur le compte de l'atelier.
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
  const metadata = { orderId, siteId: site.id };
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = totals.lines.map((l) => ({
    quantity: l.qty,
    price_data: {
      currency: 'eur',
      unit_amount: l.unitCents,
      product_data: {
        name: l.variantLabel ? `${l.name} — ${l.variantLabel}` : l.name,
        ...(l.image && /^https:\/\//.test(l.image) ? { images: [l.image] } : {}),
      },
    },
  }));
  if (totals.shippingCents > 0) {
    lineItems.push({ quantity: 1, price_data: { currency: 'eur', unit_amount: totals.shippingCents, product_data: { name: `Livraison : ${shipping.label}` } } });
  }
  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: 'fr',
      line_items: lineItems,
      ...(shipping.pickup ? {} : { shipping_address_collection: { allowed_countries: [country] as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] } }),
      phone_number_collection: { enabled: true },
      ...(email ? { customer_email: email } : {}),
      expires_at: stripeExpires,
      client_reference_id: orderId,
      metadata,
      payment_intent_data: { metadata },
      success_url: `${ctx.origin}/commande/merci?s={CHECKOUT_SESSION_ID}`,
      cancel_url: `${ctx.origin}/panier?annule=${orderId}`,
    }, { stripeAccount: site.stripeAccountId });
    await db.update(schema.siteOrder).set({ stripeSessionId: session.id, updatedAt: new Date() }).where(and(eq(schema.siteOrder.id, orderId), eq(schema.siteOrder.status, 'pending')));
    if (!session.url) throw new Error('session sans adresse');
    return NextResponse.json({ url: session.url }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[checkout] Stripe', site.slug, (e as Error).message);
    await db.update(schema.siteOrder).set({ status: 'expired', updatedAt: new Date() }).where(eq(schema.siteOrder.id, orderId));
    return fail('Le paiement n’a pas pu démarrer. Réessayez dans un instant.', 502);
  }
}
