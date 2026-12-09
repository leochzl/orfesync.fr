import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { requireUser } from '@/server/session';
import { getStripe, syncCustomer } from '@/server/stripe';

export const dynamic = 'force-dynamic';

/**
 * Resynchronise l'abonnement depuis Stripe (retour du paiement ou du portail, ouverture de l'onglet Abonnement).
 * Filet de sécurité si un webhook tarde ou manque (ex. en local sans `stripe listen`).
 */
export async function POST(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ synced: false });
  const db = createDb(process.env.DATABASE_URL!);
  const [row] = await db.select({ c: schema.user.stripeCustomerId }).from(schema.user).where(eq(schema.user.id, u.id));
  if (!row?.c) return NextResponse.json({ synced: false });
  try {
    const r = await syncCustomer(stripe, row.c);
    return NextResponse.json({ synced: !!r, status: r?.status ?? null });
  } catch (e) {
    console.error('[billing sync]', e);
    return NextResponse.json({ error: 'Synchronisation impossible' }, { status: 502 });
  }
}
