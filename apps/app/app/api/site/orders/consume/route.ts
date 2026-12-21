import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/** L'app a intégré ces commandes (vente, stock, livre de police) : { ids }. */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req, false);
  if ('error' in a) return a.error;
  const { ids } = (await req.json().catch(() => ({}))) as { ids?: unknown };
  const list = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string' && x.length <= 64).slice(0, 500) : [];
  if (list.length) {
    await a.db.update(schema.siteOrder).set({ consumedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.siteOrder.userId, a.user.id), inArray(schema.siteOrder.id, list), isNull(schema.siteOrder.consumedAt)));
  }
  return NextResponse.json({ ok: true });
}
