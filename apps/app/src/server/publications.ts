import 'server-only';
import { and, eq, isNull } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';

export type PublicationKind = 'showcase' | 'consignment_portal' | 'consignment_catalog' | 'sent_invoice';
type Db = ReturnType<typeof createDb>;

export const getDb = () => createDb(process.env.DATABASE_URL!);

/** Jeton de lien secret : 256 bits, base64url. */
export function newToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

/** Empreinte d'IP (journal du portail) : jamais l'adresse elle-même. */
export async function ipHash(ip: string | null): Promise<string | null> {
  if (!ip) return null;
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${process.env.BETTER_AUTH_SECRET ?? ''}:${ip}`)));
  return Buffer.from(d).toString('hex').slice(0, 32);
}

/**
 * Publie (ou met à jour) l'objet `refId` de l'atelier : une publication par objet et par type.
 * Le jeton reste le même d'une mise à jour à l'autre (le lien déjà envoyé continue de marcher).
 */
export async function upsertPublication(db: Db, userId: string, p: { kind: PublicationKind; refId: string; payload: unknown; slug?: string | null; expiresAt?: Date | null }) {
  const [cur] = await db.select().from(schema.publication).where(and(eq(schema.publication.userId, userId), eq(schema.publication.kind, p.kind), eq(schema.publication.refId, p.refId)));
  const now = new Date();
  if (cur) {
    await db.update(schema.publication).set({ payload: p.payload, slug: p.slug ?? cur.slug, expiresAt: p.expiresAt ?? cur.expiresAt, revokedAt: null, updatedAt: now }).where(eq(schema.publication.id, cur.id));
    return { id: cur.id, token: cur.token };
  }
  const id = crypto.randomUUID();
  const token = newToken();
  await db.insert(schema.publication).values({ id, userId, kind: p.kind, refId: p.refId, token, slug: p.slug ?? null, payload: p.payload, expiresAt: p.expiresAt ?? null });
  return { id, token };
}

export async function revokePublication(db: Db, userId: string, kind: PublicationKind, refId: string) {
  await db.update(schema.publication).set({ revokedAt: new Date(), updatedAt: new Date() }).where(and(eq(schema.publication.userId, userId), eq(schema.publication.kind, kind), eq(schema.publication.refId, refId)));
}

/** Publication active (non retirée, non expirée) par jeton ou par slug (vitrine). */
export async function findLive(db: Db, by: { token: string } | { slug: string }) {
  const where = 'token' in by ? eq(schema.publication.token, by.token) : eq(schema.publication.slug, by.slug);
  const [row] = await db.select().from(schema.publication).where(and(where, isNull(schema.publication.revokedAt)));
  if (!row || (row.expiresAt && row.expiresAt.getTime() < Date.now())) return null;
  return row;
}

export async function addPortalEvent(db: Db, pub: { id: string; userId: string }, e: { kind: string; pieceRef?: string; data?: unknown; ip?: string | null }) {
  const id = crypto.randomUUID();
  await db.insert(schema.portalEvent).values({ id, publicationId: pub.id, userId: pub.userId, kind: e.kind, pieceRef: e.pieceRef ?? null, data: e.data ?? null, ipHash: await ipHash(e.ip ?? null) });
  return id;
}

/** Événements non encore récupérés par l'app de l'atelier ; `consume` les marque lus. */
export async function pendingEvents(db: Db, userId: string) {
  return db.select().from(schema.portalEvent).where(and(eq(schema.portalEvent.userId, userId), isNull(schema.portalEvent.consumedAt)));
}
export async function consumeEvents(db: Db, userId: string, ids: string[]) {
  for (const id of ids) await db.update(schema.portalEvent).set({ consumedAt: new Date() }).where(and(eq(schema.portalEvent.id, id), eq(schema.portalEvent.userId, userId)));
}
