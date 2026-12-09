import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, gte, lt } from 'drizzle-orm';
import { createDb, markCronRun, schema } from '@orfesync/db-server';
import { isNotNull } from 'drizzle-orm';
import { getStripe, syncCustomer } from '@/server/stripe';
import { sendBillingEmail } from '@/server/billing-mail';
import { fetchMetalPrices } from '@/server/metal-prices';

export const dynamic = 'force-dynamic';

/**
 * Tâche quotidienne (Cron Trigger Cloudflare → GET avec en-tête `authorization: Bearer $CRON_SECRET`) :
 * rappels de fin d'essai J-7 et J-1, cours des métaux du jour, purge des événements de portail consommés (> 90 j),
 * réconciliation Stripe.
 */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const db = createDb(process.env.DATABASE_URL!);
  // Essai : rappels J-7 et J-1, puis « essai terminé » le jour J (une seule fois chacun, cf. billing-mail).
  let sent = 0;
  const trials: [ 7 | 1 | 0, number, number ][] = [[7, 6, 7], [1, 0, 1], [0, -1, 0]];
  for (const [days, a, b] of trials) {
    const rows = await db.select({ userId: schema.entitlement.userId, trialEndsAt: schema.entitlement.trialEndsAt })
      .from(schema.entitlement)
      .where(and(eq(schema.entitlement.status, 'trialing'), gte(schema.entitlement.trialEndsAt, new Date(Date.now() + a * 864e5)), lt(schema.entitlement.trialEndsAt, new Date(Date.now() + b * 864e5))));
    for (const r of rows) {
      const m = days ? { type: 'trial_reminder' as const, days, trialEndsAt: r.trialEndsAt! } : { type: 'trial_ended' as const, trialEndsAt: r.trialEndsAt! };
      if ((await sendBillingEmail(db, r.userId, m).catch((e) => { console.error('[cron:trial]', e); return 'skipped'; })) === 'sent') sent++;
    }
  }
  const prices = await fetchMetalPrices(db).catch((e) => { console.error('[cron:prices]', e); return 0; });
  await db.delete(schema.portalEvent).where(lt(schema.portalEvent.at, new Date(Date.now() - 90 * 864e5))).catch(() => {});
  // Réconciliation Stripe (webhook manqué, paiement en échec depuis plus de 14 j…) : tous les clients connus.
  const stripe = getStripe();
  let reconciled = 0;
  if (stripe) for (const u of await db.select({ c: schema.user.stripeCustomerId }).from(schema.user).where(isNotNull(schema.user.stripeCustomerId))) {
    if (await syncCustomer(stripe, u.c!).catch((e) => { console.error('[cron:stripe]', e); return null; })) reconciled++;
  }
  const result = { sent, reconciled, prices };
  await markCronRun(db, 'daily', result);
  return NextResponse.json({ ok: true, ...result });
}

