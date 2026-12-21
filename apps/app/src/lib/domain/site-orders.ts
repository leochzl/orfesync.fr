/**
 * Commandes du site OrfèSync → ventes de l'atelier (docs/17_SITE_BOUTIQUE.md §6). Même chemin que l'import des
 * commandes d'une boutique (docs/11_ESHOP.md) : ticket, sortie de stock, livre de police, fiche cliente.
 * Le serveur ne touche jamais au stock : l'app intègre la commande, puis la marque « consommée ».
 * Idempotence : une commande déjà intégrée a un ticket de référence `SITE-{n°}` ; elle n'est jamais intégrée deux fois.
 */
import type { Client, LocalStore, Piece, PosSale } from '@orfesync/db-local';
import type { OrderLine, SiteOrder } from '@orfesync/site-kit';
import { eshopBuyerResolver, type ImportResult } from './import';
import { currentStatus } from './consignments';
import { pieceStates } from './pieces';
import { canSell, recordPosSale, type CartLine } from './pos';

const live = <T extends { deletedAt?: string }>(rows: T[]) => rows.filter((r) => !r.deletedAt);

export const siteOrderRef = (o: Pick<SiteOrder, 'number'>) => `SITE-${o.number}`;

/** Ticket de la commande, si elle est déjà intégrée. */
export function siteOrderSale(store: LocalStore, o: Pick<SiteOrder, 'number'>): PosSale | undefined {
  const ref = siteOrderRef(o);
  return live(store.all('posSales')).find((s) => s.externalRef === ref);
}

export interface SellableUnit { piece: Piece; units: number; reserved: boolean }

/**
 * Pièces d'une déclinaison vendables à l'atelier (ni en dépôt, ni au salon, ni vendues), avec le nombre d'unités
 * (séries : exemplaires restants). Par défaut sans les pièces réservées, comme le stock publié (`availableByVariant`).
 * Pièces suivies à l'unité d'abord (les plus anciennes), puis les séries.
 */
export function sellableUnits(store: LocalStore, variantId: string, opts: { includeReserved?: boolean } = {}): SellableUnit[] {
  const pieces = live(store.all('pieces')).filter((p) => p.variantId === variantId && (opts.includeReserved || (!p.reservedAt && !p.reservedFor)));
  const states = pieceStates(store.all('movements'), pieces, store.all('locations'));
  return pieces
    .flatMap((p) => {
      const st = states.get(p.id);
      if (st?.status !== 'workshop' || !st.qty || canSell(store, p)) return [];
      return [{ piece: p, units: p.seriesQty ? st.qty : 1, reserved: !!(p.reservedAt || p.reservedFor) }];
    })
    .sort((a, b) => Number(!!a.piece.seriesQty) - Number(!!b.piece.seriesQty) || a.piece.createdAt.localeCompare(b.piece.createdAt));
}

export type SiteOrderPlan =
  | { ok: true; lines: CartLine[] }
  | { ok: false; missing: { line: OrderLine; need: number; have: number }[] };

/** Pièces à sortir du stock pour une commande (une ligne de ticket par unité, au prix payé). */
export function planSiteOrder(store: LocalStore, order: SiteOrder): SiteOrderPlan {
  const taken = new Map<string, number>();
  const lines: CartLine[] = [];
  const missing: { line: OrderLine; need: number; have: number }[] = [];
  for (const l of order.lines) {
    const picked: string[] = [];
    for (const u of sellableUnits(store, l.variantId)) {
      let left = u.units - (taken.get(u.piece.id) ?? 0);
      while (left > 0 && picked.length < l.qty) {
        picked.push(u.piece.id);
        taken.set(u.piece.id, (taken.get(u.piece.id) ?? 0) + 1);
        left--;
      }
      if (picked.length >= l.qty) break;
    }
    if (picked.length < l.qty) missing.push({ line: l, need: l.qty, have: picked.length });
    else lines.push(...picked.map((pieceId) => ({ pieceId, priceCents: l.unitCents })));
  }
  return missing.length ? { ok: false, missing } : { ok: true, lines };
}

/** Acheteuse de la commande → champs d'une fiche cliente (« Jeanne Martin » → prénom + nom). */
export function siteBuyer(order: SiteOrder): Partial<Client> | undefined {
  const full = (order.customer.name || order.address?.name || '').trim().replace(/\s+/g, ' ');
  if (!full) return undefined;
  const i = full.indexOf(' ');
  const [firstName, name] = i > 0 ? [full.slice(0, i), full.slice(i + 1)] : [undefined, full];
  const a = order.address;
  const address = a && (a.line1 || a.city) ? { ...(a.line1 ? { line1: a.line1 } : {}), ...(a.line2 ? { line2: a.line2 } : {}), ...(a.postalCode ? { postalCode: a.postalCode } : {}), ...(a.city ? { city: a.city } : {}) } : undefined;
  return {
    name,
    ...(firstName ? { firstName } : {}),
    ...(order.customer.email ? { email: order.customer.email.trim() } : {}),
    ...(order.customer.phone ? { phone: order.customer.phone.trim() } : {}),
    ...(address ? { address } : {}),
  };
}

/**
 * Intègre une commande payée : vente (carte), fiche cliente retrouvée ou créée. `lines` : pièces choisies à la main
 * (conflit réglé avec une autre pièce) ; sinon, choix automatique. Lève une erreur si des pièces manquent.
 */
export async function integrateSiteOrder(store: LocalStore, order: SiteOrder, lines?: CartLine[]): Promise<PosSale> {
  const existing = siteOrderSale(store, order);
  if (existing) return existing;
  if (order.status !== 'paid' && order.status !== 'shipped') throw new Error(`Commande n° ${order.number} non payée.`);
  let chosen = lines;
  if (!chosen) {
    const plan = planSiteOrder(store, order);
    if (!plan.ok) throw new Error(`Commande n° ${order.number} : pas assez de pièces disponibles à l’atelier.`);
    chosen = plan.lines;
  }
  const res: ImportResult = { created: 0, models: 0, updated: 0, skipped: 0, invalid: 0 };
  const clientId = await eshopBuyerResolver(store, [], res)(siteBuyer(order));
  const buyerName = (order.customer.name || order.address?.name || '').trim();
  return recordPosSale(store, {
    lines: chosen,
    discountCents: 0,
    method: 'card',
    eshop: { at: order.paidAt ?? order.createdAt, ref: siteOrderRef(order), ...(buyerName ? { buyerName } : {}), keys: [`site:${order.id}`], ...(clientId ? { clientId } : {}) },
  });
}

/** Commande remboursée ou annulée après son intégration : un retour de pièce est à enregistrer (ticket encore valide). */
export function needsReturn(store: LocalStore, order: SiteOrder): PosSale | undefined {
  if (order.status !== 'refunded' && order.status !== 'cancelled') return undefined;
  const sale = siteOrderSale(store, order);
  return sale && !sale.cancelledAt ? sale : undefined;
}

/** Statut d'une pièce pour l'écran de choix (« au salon », « en dépôt »…). */
export const pieceWhere = (store: LocalStore, pieceId: string) => currentStatus(store, pieceId);

export interface SiteSyncResult { integrated: number; conflicts: SiteOrder[] }

interface SiteSyncDeps {
  fetchPending: () => Promise<SiteOrder[]>;
  consume: (ids: string[]) => Promise<unknown>;
  /** Après au moins une intégration (republication du catalogue). */
  after?: () => Promise<unknown>;
}

let running: Promise<SiteSyncResult> | null = null;

/**
 * Récupère les commandes payées non intégrées et les transforme en ventes. Conflit (pièce vendue entre-temps) : la
 * commande n'est PAS consommée, elle reste « À régler » dans Mon site › Commandes. Une seule exécution à la fois.
 */
export function syncSiteOrders(store: LocalStore, deps: SiteSyncDeps): Promise<SiteSyncResult> {
  if (running) return running;
  running = (async (): Promise<SiteSyncResult> => {
    if (store.isReadOnly?.()) return { integrated: 0, conflicts: [] };
    let orders: SiteOrder[];
    try {
      orders = await deps.fetchPending();
    } catch {
      return { integrated: 0, conflicts: [] };
    }
    const consumed: string[] = [];
    const conflicts: SiteOrder[] = [];
    let integrated = 0;
    for (const o of [...orders].sort((a, b) => a.number - b.number)) {
      if (siteOrderSale(store, o)) { consumed.push(o.id); continue; }
      if (o.status !== 'paid' && o.status !== 'shipped') continue;
      const plan = planSiteOrder(store, o);
      if (!plan.ok) { conflicts.push(o); continue; }
      try {
        await integrateSiteOrder(store, o, plan.lines);
        integrated++;
        consumed.push(o.id);
      } catch (e) {
        console.warn('Site : commande non intégrée', o.number, e);
        conflicts.push(o);
      }
    }
    if (consumed.length) await deps.consume(consumed).catch(() => { /* rejoué à la prochaine synchro (idempotent) */ });
    if (integrated && deps.after) await deps.after().catch(() => {});
    return { integrated, conflicts };
  })().finally(() => (running = null));
  return running;
}
