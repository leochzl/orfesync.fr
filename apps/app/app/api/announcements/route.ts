import { NextResponse, type NextRequest } from 'next/server';
import { and, desc, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { requireUser } from '@/server/session';
import { computeEntitlement } from '@/server/entitlement';

export const dynamic = 'force-dynamic';

/** Bandeaux publiés depuis l'admin (Admin › Annonces), filtrés selon le statut d'abonnement. Aucune donnée de l'atelier. */
export async function GET(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createDb(process.env.DATABASE_URL!);
  const now = new Date();
  const { status } = await computeEntitlement(u.id, new Date(u.createdAt));
  const audience = status === 'suspended' ? 'read_only' : status === 'past_due' ? 'active' : status;
  const rows = await db.select().from(schema.announcement)
    .where(and(
      eq(schema.announcement.active, true),
      or(isNull(schema.announcement.startsAt), lte(schema.announcement.startsAt, now)),
      or(isNull(schema.announcement.endsAt), gt(schema.announcement.endsAt, now)),
      or(eq(schema.announcement.audience, 'all'), eq(schema.announcement.audience, audience)),
    ))
    .orderBy(desc(schema.announcement.createdAt)).limit(3);
  return NextResponse.json(
    { announcements: rows.map((r) => ({ id: r.id, title: r.title, message: r.message, tone: r.tone, linkUrl: r.linkUrl, linkLabel: r.linkLabel })) },
    { headers: { 'cache-control': 'no-store' } },
  );
}
