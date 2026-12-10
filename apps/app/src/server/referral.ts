import 'server-only';
import type Stripe from 'stripe';
import { and, eq, inArray } from 'drizzle-orm';
import { createDb, schema, findReferralCode, getOrCreateReferralCode, REFERRAL, referralUrl, rewardReferrer } from '@orfesync/db-server';

type Db = ReturnType<typeof createDb>;

/** Adresse du site (liens parrainés). */
export const webUrl = () => (process.env.NEXT_PUBLIC_WEB_URL ?? 'https://orfesync.fr').replace(/\/$/, '');

/** Code du compte (créé à la demande ; `hint` = nom de l'atelier pour un code lisible). */
export async function codeFor(db: Db, userId: string, hint?: string | null): Promise<string | null> {
  if (userId.startsWith('dev-')) return null; // compte de développement sans base
  const r = await getOrCreateReferralCode(db, userId, hint ?? null).catch((e) => {
    console.error('[referral] code', (e as Error).message);
    return null;
  });
  return r?.code ?? null;
}

/** Code existant seulement (surfaces publiques : on n'en crée pas pour un tiers). */
export const existingCodeFor = (db: Db, userId: string) => findReferralCode(db, userId).catch(() => null);

export const refLink = (code: string | null, source: string, path = '/') => referralUrl(webUrl(), code, source, path);

/**
 * Récompense du parrain quand `referredId` s'abonne : crédit client Stripe (-9 €) s'il est abonné, sinon essai +30 j.
 * Appelée à chaque synchro Stripe ; idempotente (referral.rewardedAt). Ne lève jamais.
 */
export async function rewardOnSubscribe(stripe: Stripe, db: Db, referredId: string) {
  try {
    const reward = await rewardReferrer(db, referredId, async (referrerId, referralId) => {
      const [row] = await db
        .select({ customer: schema.user.stripeCustomerId, sub: schema.entitlement.stripeSubscriptionId })
        .from(schema.entitlement)
        .innerJoin(schema.user, eq(schema.user.id, schema.entitlement.userId))
        .where(and(eq(schema.entitlement.userId, referrerId), inArray(schema.entitlement.status, ['active', 'past_due'])));
      if (!row?.customer || !row.sub) return false;
      await stripe.customers.createBalanceTransaction(
        row.customer,
        { amount: -REFERRAL.referrerRewardCents, currency: 'eur', description: 'Parrainage OrfèSync : 1 mois offert', metadata: { referralId } },
        { idempotencyKey: `orfesync-referral-${referralId}` },
      );
      return true;
    });
    if (reward) console.info(`[referral] récompense parrain : ${reward}`);
  } catch (e) {
    console.error('[referral] récompense', (e as Error).message);
  }
}
