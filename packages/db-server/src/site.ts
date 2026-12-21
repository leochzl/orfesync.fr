/**
 * Accès aux sites et commandes (docs/17_SITE_BOUTIQUE.md), partagé par apps/app (API) et apps/sites (rendu, panier).
 */
import { and, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import { matchHost, type Reservation, type SiteCatalog, type SiteContent, type SiteOrder, type SiteSettings, type OrderStatus } from '@orfesync/site-kit';
import type { Db } from './index';
import * as schema from './schema';

export type SiteRow = typeof schema.site.$inferSelect;
export type SiteOrderRow = typeof schema.siteOrder.$inferSelect;

/** Durée de la réservation pendant le paiement. */
export const RESERVATION_MINUTES = 30;

export const siteContent = (s: SiteRow) => s.content as SiteContent;
export const siteCatalog = (s: SiteRow) => (s.catalog as SiteCatalog | null) ?? null;
export const siteSettings = (s: SiteRow) => s.settings as SiteSettings;

export async function getSiteByUser(db: Db, userId: string): Promise<SiteRow | null> {
  const [row] = await db.select().from(schema.site).where(eq(schema.site.userId, userId));
  return row ?? null;
}

export async function getSiteBySlug(db: Db, slug: string): Promise<SiteRow | null> {
  const [row] = await db.select().from(schema.site).where(eq(schema.site.slug, slug));
  return row ?? null;
}

/** Site servi par ce nom d'hôte (sous-domaine ou domaine personnalisé actif). */
export async function findSiteByHost(db: Db, host: string, rootDomain: string): Promise<{ site: SiteRow; via: 'subdomain' | 'custom' } | null> {
  const m = matchHost(host, rootDomain);
  if (m.kind === 'root') return null;
  if (m.kind === 'subdomain') {
    const site = await getSiteBySlug(db, m.slug);
    return site ? { site, via: 'subdomain' } : null;
  }
  const [row] = await db.select({ site: schema.site }).from(schema.siteDomain).innerJoin(schema.site, eq(schema.site.id, schema.siteDomain.siteId))
    .where(and(eq(schema.siteDomain.hostname, m.host), eq(schema.siteDomain.status, 'active')));
  return row ? { site: row.site, via: 'custom' } : null;
}

export async function isSlugTaken(db: Db, slug: string, exceptUserId?: string): Promise<boolean> {
  const [row] = await db.select({ userId: schema.site.userId }).from(schema.site).where(eq(schema.site.slug, slug));
  return !!row && row.userId !== exceptUserId;
}

export async function getOffer(db: Db, userId: string): Promise<'app' | 'site'> {
  const [row] = await db.select({ offer: schema.entitlement.offer }).from(schema.entitlement).where(eq(schema.entitlement.userId, userId));
  return row?.offer === 'site' ? 'site' : 'app';
}

/**
 * Quantités retenues par les commandes : en paiement (non expirées) ou payées/expédiées, tant que l'app ne les a pas
 * reprises dans un catalogue publié après les avoir intégrées (docs/17_SITE_BOUTIQUE.md §6).
 */
export async function siteReservations(db: Db, site: SiteRow, now = new Date()): Promise<Reservation[]> {
  const notInCatalog = site.catalogPublishedAt
    ? or(isNull(schema.siteOrder.consumedAt), gt(schema.siteOrder.consumedAt, site.catalogPublishedAt))
    : undefined;
  const rows = await db.select({ lines: schema.siteOrder.lines }).from(schema.siteOrder).where(and(
    eq(schema.siteOrder.siteId, site.id),
    or(and(eq(schema.siteOrder.status, 'pending'), gt(schema.siteOrder.expiresAt, now)), inArray(schema.siteOrder.status, ['paid', 'shipped'])),
    notInCatalog,
  ));
  return rows.flatMap((r) => (r.lines as { variantId: string; qty: number }[]).map((l) => ({ variantId: l.variantId, qty: l.qty })));
}

/** Numéro de commande suivant (atomique). Pris au paiement seulement, jamais à la création du panier. */
export async function nextOrderNumber(db: Db, siteId: string): Promise<number> {
  const [row] = await db.update(schema.site).set({ orderSeq: sql`${schema.site.orderSeq} + 1` }).where(eq(schema.site.id, siteId)).returning({ n: schema.site.orderSeq });
  if (!row) throw new Error('site introuvable');
  return row.n;
}

export function toSiteOrder(r: SiteOrderRow): SiteOrder {
  return {
    id: r.id,
    number: r.number ?? 0, // toujours posé une fois payée (seules les commandes payées sortent du serveur)
    status: r.status as OrderStatus,
    lines: r.lines as SiteOrder['lines'],
    subtotalCents: r.subtotalCents,
    shippingCents: r.shippingCents,
    totalCents: r.totalCents,
    shipping: r.shipping as SiteOrder['shipping'],
    customer: (r.customer as SiteOrder['customer']) ?? {},
    ...(r.address ? { address: r.address as SiteOrder['address'] } : {}),
    createdAt: r.createdAt.toISOString(),
    ...(r.paidAt ? { paidAt: r.paidAt.toISOString() } : {}),
    ...(r.shippedAt ? { shippedAt: r.shippedAt.toISOString() } : {}),
    ...(r.carrier ? { carrier: r.carrier } : {}),
    ...(r.tracking ? { tracking: r.tracking } : {}),
  };
}

export async function listSiteOrders(db: Db, userId: string, opts: { pending?: boolean; limit?: number } = {}): Promise<SiteOrderRow[]> {
  const where = opts.pending
    ? and(eq(schema.siteOrder.userId, userId), isNull(schema.siteOrder.consumedAt), inArray(schema.siteOrder.status, ['paid', 'shipped', 'refunded', 'cancelled']))
    : and(eq(schema.siteOrder.userId, userId), inArray(schema.siteOrder.status, ['paid', 'shipped', 'refunded', 'cancelled']));
  return db.select().from(schema.siteOrder).where(where).orderBy(desc(schema.siteOrder.createdAt)).limit(opts.limit ?? 200);
}
