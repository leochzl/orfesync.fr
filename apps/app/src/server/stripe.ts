import 'server-only';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { sendBillingEmail } from './billing-mail';
import { rewardOnSubscribe } from './referral';

export const PLANS = { monthly: 'orfesync_monthly', yearly: 'orfesync_yearly', site_monthly: 'orfesync_site_monthly', site_yearly: 'orfesync_site_yearly' } as const;
export type Plan = keyof typeof PLANS;

/** Paiement en échec : au-delà de ce délai sans régularisation, le compte passe en lecture seule (docs/19_ABONNEMENT.md §4). */
export const PAST_DUE_DAYS = 14;

export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
}

export async function priceFor(stripe: Stripe, plan: Plan) {
  const env = plan === 'monthly' ? process.env.STRIPE_PRICE_MONTHLY : plan === 'yearly' ? process.env.STRIPE_PRICE_YEARLY : undefined;
  if (env) return env;
  const r = await stripe.prices.list({ lookup_keys: [PLANS[plan]], active: true, limit: 1 });
  if (!r.data[0]) throw new Error(`Prix Stripe introuvable (${PLANS[plan]}) — lancez « pnpm --filter @orfesync/app stripe:setup »`);
  return r.data[0].id;
}

/** Configuration du portail client propre à OrfèSync (créée par `stripe:setup`, metadata app=orfesync). */
let portalConfigCache: string | null | undefined;
export async function portalConfiguration(stripe: Stripe) {
  if (process.env.STRIPE_PORTAL_CONFIG) return process.env.STRIPE_PORTAL_CONFIG;
  if (portalConfigCache !== undefined) return portalConfigCache ?? undefined;
  const r = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  portalConfigCache = r.data.find((c) => c.metadata?.app === 'orfesync')?.id ?? null;
  return portalConfigCache ?? undefined;
}

export async function ensureCustomer(stripe: Stripe, user: { id: string; email: string; name: string }) {
  const db = createDb(process.env.DATABASE_URL!);
  const [row] = await db.select({ c: schema.user.stripeCustomerId }).from(schema.user).where(eq(schema.user.id, user.id));
  if (row?.c) return row.c;
  const c = await stripe.customers.create({ email: user.email, name: user.name, metadata: { userId: user.id }, preferred_locales: ['fr'] });
  await db.update(schema.user).set({ stripeCustomerId: c.id }).where(eq(schema.user.id, user.id));
  return c.id;
}

/** Abonnement qui fait foi quand un client en a plusieurs (ancien résilié + nouveau) : utilisable d'abord, puis le plus récent. */
const RANK: Record<string, number> = { active: 0, trialing: 0, past_due: 1, unpaid: 2, incomplete: 3, paused: 4, canceled: 5, incomplete_expired: 6 };
const pick = (subs: Stripe.Subscription[]) =>
  [...subs].sort((a, b) => (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9) || b.created - a.created)[0];

const invoiceOf = (sub: Stripe.Subscription) => (sub.latest_invoice && typeof sub.latest_invoice === 'object' ? sub.latest_invoice : null);

/** Statut d'accès déduit de l'abonnement Stripe. */
export function accessStatus(sub: Stripe.Subscription, now = Date.now()): 'active' | 'past_due' | 'read_only' {
  if (sub.status === 'active' || sub.status === 'trialing') return 'active';
  if (sub.status === 'past_due') {
    const inv = invoiceOf(sub);
    const since = inv?.status === 'open' ? inv.created * 1000 : now;
    return now - since > PAST_DUE_DAYS * 864e5 ? 'read_only' : 'past_due';
  }
  return 'read_only';
}

/**
 * Stripe → table entitlement (source de vérité de l'accès), par CLIENT : on relit tous ses abonnements, ce qui rend
 * l'ordre d'arrivée des webhooks sans importance. Appelée par le webhook, au retour du paiement / du portail et par le cron.
 * Envoie aussi les e-mails d'abonnement (reçu, résiliation, fin), chacun une seule fois.
 */
export async function syncCustomer(stripe: Stripe, customerId: string) {
  const db = createDb(process.env.DATABASE_URL!);
  let [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.stripeCustomerId, customerId)).limit(1);
  if (!u) {
    const c = await stripe.customers.retrieve(customerId);
    const uid = !c.deleted ? c.metadata?.userId : undefined;
    if (!uid) return null; // client d'une autre application du compte Stripe : ignoré
    [u] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.id, uid)).limit(1);
    if (!u) return null;
    await db.update(schema.user).set({ stripeCustomerId: customerId }).where(eq(schema.user.id, u.id));
  }
  const subs = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 20, expand: ['data.latest_invoice'] });
  const sub = pick(subs.data);
  if (!sub) return null;

  const [old] = await db.select().from(schema.entitlement).where(eq(schema.entitlement.userId, u.id));
  const item = sub.items.data[0];
  const plan = item?.price.lookup_key?.includes('yearly') || item?.price.recurring?.interval === 'year' ? 'yearly' : 'monthly';
  // Offre site & boutique (docs/17_SITE_BOUTIQUE.md §2) : déduite du prix ; un abonnement inactif ne retire pas le site
  // (il passe en lecture seule avec le compte), un abonnement actif à l'app seule le retire.
  const offer = item?.price.lookup_key?.includes('site') ? 'site' : 'app';
  const periodEnd = item?.current_period_end ? new Date(item.current_period_end * 1000) : null;
  const computed = accessStatus(sub);
  const status = old?.status === 'suspended' ? 'suspended' : computed; // suspension admin : jamais levée par Stripe
  const values = { status, plan, offer, currentPeriodEnd: periodEnd, stripeSubscriptionId: sub.id, cancelAtPeriodEnd: !!(sub.cancel_at_period_end || sub.cancel_at), updatedAt: new Date() };
  await db.insert(schema.entitlement).values({ userId: u.id, ...values }).onConflictDoUpdate({ target: schema.entitlement.userId, set: values });
  // Parrainage : le filleul vient de s'abonner → mois offert au parrain (une seule fois, docs/9_PROPAGATION.md §5).
  if (status === 'active' && sub.status === 'active') await rewardOnSubscribe(stripe, db, u.id);

  // E-mails (anti-doublon atomique dans sendBillingEmail)
  const inv = invoiceOf(sub);
  if (inv?.status === 'paid') await sendBillingEmail(db, u.id, { type: 'invoice', invoice: inv, plan, periodEnd, planAmount: item?.price.unit_amount }).catch((e) => console.error('[billing mail] invoice', e));
  const endsAt = sub.cancel_at ? new Date(sub.cancel_at * 1000) : periodEnd;
  if (values.cancelAtPeriodEnd && sub.status !== 'canceled' && endsAt) await sendBillingEmail(db, u.id, { type: 'cancel_scheduled', subId: sub.id, endsAt }).catch((e) => console.error('[billing mail] cancel', e));
  if (sub.status === 'canceled' && !subs.data.some((s) => RANK[s.status]! <= 1)) {
    const endedAt = sub.ended_at ? new Date(sub.ended_at * 1000) : new Date();
    if (Date.now() - endedAt.getTime() < 3 * 864e5) await sendBillingEmail(db, u.id, { type: 'ended', subId: sub.id }).catch((e) => console.error('[billing mail] ended', e));
  }
  return { userId: u.id, status, subscription: sub.id };
}

export const customerIdOf = (c: string | Stripe.Customer | Stripe.DeletedCustomer | null | undefined) => (typeof c === 'string' ? c : c?.id ?? null);
