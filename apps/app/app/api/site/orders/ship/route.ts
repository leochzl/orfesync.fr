import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSiteByUser, toSiteOrder } from '@orfesync/db-server/site';
import { sendShippedEmail, siteAuth, workshopNotifyEmail } from '@/server/site';

export const dynamic = 'force-dynamic';

/** Commande expédiée (ou prête au retrait) : { id, carrier?, tracking? } → e-mail à la cliente. */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req, false);
  if ('error' in a) return a.error;
  const body = (await req.json().catch(() => ({}))) as { id?: string; carrier?: string; tracking?: string };
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s || typeof body.id !== 'string') return NextResponse.json({ error: 'Commande introuvable.' }, { status: 404 });
  const carrier = typeof body.carrier === 'string' ? body.carrier.trim().slice(0, 60) || null : null;
  const tracking = typeof body.tracking === 'string' ? body.tracking.replace(/\s+/g, '').slice(0, 60) || null : null;
  const [row] = await a.db.update(schema.siteOrder).set({ status: 'shipped', shippedAt: new Date(), carrier, tracking, updatedAt: new Date() })
    .where(and(eq(schema.siteOrder.id, body.id), eq(schema.siteOrder.siteId, s.id), inArray(schema.siteOrder.status, ['paid', 'shipped']))).returning();
  if (!row) return NextResponse.json({ error: 'Commande introuvable ou pas encore payée.' }, { status: 404 });
  const order = toSiteOrder(row);
  let emailed = true;
  try {
    await sendShippedEmail(s, order, (await workshopNotifyEmail(a.db, s)) ?? undefined);
  } catch (e) {
    console.error('[site ship mail]', e);
    emailed = false;
  }
  return NextResponse.json({ order, emailed });
}
