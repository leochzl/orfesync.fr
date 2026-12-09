import { NextResponse, type NextRequest } from 'next/server';
import { inArray } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSessionUserId } from '@/server/auth-session';
import { consumeEvents, getDb, pendingEvents } from '@/server/publications';

export const dynamic = 'force-dynamic';

/**
 * Événements des publications de l'atelier connecté (ventes déclarées sur le portail…).
 * GET → { events: [{ id, kind, pieceRef, data, at, publication: { kind, refId } | null }] } (non consommés, 500 max)
 * POST { ids: string[] } → { ok: true } : marque ces événements comme récupérés.
 */
async function auth(req: NextRequest) {
  if (!process.env.DATABASE_URL) return { error: NextResponse.json({ events: [] }) } as const;
  const userId = await getSessionUserId(req);
  if (!userId) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) } as const;
  return { userId } as const;
}

export async function GET(req: NextRequest) {
  const a = await auth(req);
  if ('error' in a) return a.error;
  const db = getDb();
  const rows = (await pendingEvents(db, a.userId)).slice(0, 500);
  const pubIds = [...new Set(rows.map((r) => r.publicationId))];
  const pubs = pubIds.length
    ? await db.select({ id: schema.publication.id, kind: schema.publication.kind, refId: schema.publication.refId }).from(schema.publication).where(inArray(schema.publication.id, pubIds))
    : [];
  const byId = new Map(pubs.map((p) => [p.id, { kind: p.kind, refId: p.refId }]));
  return NextResponse.json({
    events: rows.map((r) => ({ id: r.id, kind: r.kind, pieceRef: r.pieceRef, data: r.data, at: r.at.toISOString(), publication: byId.get(r.publicationId) ?? null })),
  });
}

export async function POST(req: NextRequest) {
  const a = await auth(req);
  if ('error' in a) return a.error;
  const { ids } = (await req.json().catch(() => ({}))) as { ids?: unknown };
  if (!Array.isArray(ids) || ids.length > 1000 || !ids.every((i) => typeof i === 'string')) return NextResponse.json({ error: 'ids invalides.' }, { status: 400 });
  await consumeEvents(getDb(), a.userId, ids as string[]);
  return NextResponse.json({ ok: true });
}
