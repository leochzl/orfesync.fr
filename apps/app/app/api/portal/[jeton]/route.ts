import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, gte, sql } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { addPortalEvent, findLive, getDb, ipHash } from '@/server/publications';
import { canCancelOnPortal, portalState, type PortalPayload } from '@/features/consignment/portal-state';
import { notifySales } from '@/server/sale-notice';

export const dynamic = 'force-dynamic';

/**
 * Page de gestion du dépôt, sans compte (docs/15_CATALOGUE_DEPOT.md §5). Le jeton du lien suffit.
 * Chaque déclaration prévient l'atelier par e-mail (un par heure au plus, src/server/sale-notice.ts).
 * POST { action: 'declare', ref, date? (AAAA-MM-JJ) } → déclare la pièce vendue
 * POST { action: 'cancel', ref } → annule une déclaration faite ici, pendant 24 h
 * Ne touche jamais au stock : crée un `portal_event` que l'app de l'atelier applique à sa prochaine synchro.
 */

// Limite de débit simple : par jeton + IP en mémoire (par instance), et par publication en base.
const hits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const MAX_EVENTS_PER_HOUR = 200;

function limited(key: string): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > MAX_PER_WINDOW;
}

const clientIp = (req: NextRequest) => req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

export async function POST(req: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  if (!process.env.DATABASE_URL || !/^[\w-]{20,100}$/.test(jeton)) return NextResponse.json({ error: 'Lien invalide.' }, { status: 404 });
  const ip = clientIp(req);
  if (limited(`${jeton}:${(await ipHash(ip)) ?? '-'}`)) return NextResponse.json({ error: 'Trop de demandes, réessayez dans une minute.' }, { status: 429 });

  const db = getDb();
  const pub = await findLive(db, { token: jeton });
  if (!pub || pub.kind !== 'consignment_portal') return NextResponse.json({ error: 'Ce lien n’est plus actif.' }, { status: 404 });

  const [{ n } = { n: 0 }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.portalEvent)
    .where(and(eq(schema.portalEvent.publicationId, pub.id), gte(schema.portalEvent.at, new Date(Date.now() - 3_600_000))));
  if (n >= MAX_EVENTS_PER_HOUR) return NextResponse.json({ error: 'Trop de demandes, réessayez plus tard.' }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { action?: unknown; ref?: unknown; date?: unknown };
  const ref = typeof body.ref === 'string' ? body.ref.trim().slice(0, 60) : '';
  const payload = pub.payload as PortalPayload;
  if (payload.status !== 'active') return NextResponse.json({ error: 'Le dépôt est en cours de retour : les déclarations sont fermées.' }, { status: 409 });
  const events = await db
    .select({ kind: schema.portalEvent.kind, pieceRef: schema.portalEvent.pieceRef, at: schema.portalEvent.at })
    .from(schema.portalEvent)
    .where(eq(schema.portalEvent.publicationId, pub.id));
  const state = portalState(payload, events.map((e) => ({ ...e, at: e.at.toISOString() })));
  const cur = state.get(ref.toUpperCase());
  if (!cur) return NextResponse.json({ error: 'Pièce inconnue dans ce dépôt.' }, { status: 404 });

  if (body.action === 'declare') {
    if (cur.sold) return NextResponse.json({ error: 'Cette pièce est déjà déclarée vendue.' }, { status: 409 });
    const today = new Date().toISOString().slice(0, 10);
    const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && body.date <= today && body.date >= payload.startDate ? body.date : today;
    await addPortalEvent(db, pub, { kind: 'sale_declared', pieceRef: cur.ref, data: { date }, ip });
    await notifySales(db, pub.userId).catch((e) => console.error('[portal] notification', e));
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'cancel') {
    if (!canCancelOnPortal(cur, Date.now(), payload.cancelHours ?? 24)) return NextResponse.json({ error: 'Annulation impossible : passé 24 h, contactez l’atelier.' }, { status: 409 });
    await addPortalEvent(db, pub, { kind: 'sale_cancelled', pieceRef: cur.ref, ip });
    await notifySales(db, pub.userId).catch((e) => console.error('[portal] notification', e));
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 });
}
