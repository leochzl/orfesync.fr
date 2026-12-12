import { OUTSIDE, WORKSHOP, pieceLocation, type PaymentMethod } from '@orfesync/stock';
import type { LocalStore, Piece, PosSale } from '@orfesync/db-local';
import { workshopName } from './workshop';
import { ensureBaseLocations, journal, writeMovements } from './journal';
import { reverseInBatch } from './materials';
import { recordRegistry } from './registry';
import { nextDocNumber } from './numbering';
import { currentStatus, pieceCtx, pieceMove } from './consignments';
import { splitTotal } from './fairs';

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  card: 'Carte',
  transfer: 'Virement',
  cheque: 'Chèque',
  other: 'Autre',
};
/** Modes proposés en caisse (docs/4_UI_UX.md §5.8). */
export const POS_METHODS: PaymentMethod[] = ['cash', 'card', 'transfer', 'other'];

const eur = (c: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(c / 100);

/** Pièce vendable en caisse : en stock à l'atelier ou au salon (pas en dépôt, pas vendue). */
export function canSell(store: LocalStore, piece: Piece, fairLocationId?: string): string | null {
  const status = currentStatus(store, piece.id);
  if (status === 'sold') return `${piece.ref} est déjà vendue.`;
  if (status === 'consigned') return `${piece.ref} est en dépôt dans une boutique.`;
  if (status === 'missing') return `${piece.ref} est signalée manquante.`;
  const loc = pieceLocation(journal(store), piece.id);
  if (!loc || loc === OUTSIDE) return `${piece.ref} n'est pas en stock.`;
  if (status !== 'workshop' && loc !== fairLocationId) return `${piece.ref} est ailleurs (${status}).`;
  return null;
}

export interface CartLine {
  pieceId: string;
  priceCents: number;
}

/**
 * Encaissement : ticket numéroté, mouvement `sale` par pièce (emplacement actuel → hors stock, prix après remise
 * réparti au prorata) et écritures du livre de police, dans un seul lot. Ticket par e-mail : mis en file `outbox`.
 */
export async function recordPosSale(
  store: LocalStore,
  input: {
    fairId?: string; lines: CartLine[]; discountCents: number; method: PaymentMethod; receiptEmail?: string;
    /** Vente en ligne importée (docs/11_ESHOP.md) : date de la commande, n° de commande, acheteur. */
    eshop?: { at: string; ref: string; buyerName?: string; keys?: string[] };
  },
): Promise<PosSale> {
  if (!input.lines.length) throw new Error('Panier vide.');
  const fair = input.fairId ? store.get('fairs', input.fairId) : undefined;
  const pieces = input.lines.map((l) => store.get('pieces', l.pieceId));
  pieces.forEach((p, i) => {
    if (!p) throw new Error(`Pièce introuvable (${input.lines[i]!.pieceId}).`);
    const err = canSell(store, p, fair?.locationId);
    if (err) throw new Error(err);
  });
  const subtotal = input.lines.reduce((s, l) => s + l.priceCents, 0);
  const discount = Math.max(0, Math.min(subtotal, Math.round(input.discountCents)));
  const total = subtotal - discount;
  const shares = splitTotal(input.lines.map((l) => l.priceCents), total);
  const now = input.eshop?.at ?? new Date().toISOString();
  const all = journal(store);
  const number = nextDocNumber(store, 'TIC', new Date(now));
  let sale!: PosSale;
  await store.batch((b) => {
    const id = b.newId();
    const moves = writeMovements(
      b,
      pieces.map((p, i) =>
        pieceMove(p!, 'sale', pieceLocation(all, p!.id) ?? WORKSHOP, OUTSIDE, {
          totalPriceCents: shares[i]!,
          payment: { method: input.method },
          docType: 'pos',
          docId: id,
          note: input.eshop ? `Commande en ligne n° ${input.eshop.ref} (ticket ${number})` : fair ? `Ticket ${number} — salon ${fair.name}` : `Ticket ${number}`,
        }),
      ),
      now,
    );
    recordRegistry(b, store, moves.map((m, i) => ({ movement: m, ctx: pieceCtx(pieces[i]!, { kind: 'anonymous', name: input.eshop?.buyerName || (input.eshop ? 'Client en ligne' : 'Client de passage') }, input.eshop ? `${number} (commande ${input.eshop.ref})` : number) })));
    sale = b.insert('posSales', {
      id,
      ...(fair ? { fairId: fair.id } : {}),
      number,
      at: now,
      lines: input.lines.map((l, i) => ({ pieceId: l.pieceId, label: `${pieces[i]!.label} (${pieces[i]!.ref})`, priceCents: l.priceCents })),
      discountCents: discount,
      totalCents: total,
      method: input.method,
      ...(input.receiptEmail ? { receiptEmail: input.receiptEmail.trim() } : {}),
      movementIds: moves.map((m) => m.id),
      ...(input.eshop ? { channel: 'eshop', externalRef: input.eshop.ref, ...(input.eshop.buyerName ? { buyerName: input.eshop.buyerName } : {}), ...(input.eshop.keys ? { externalKeys: input.eshop.keys } : {}) } : {}),
    } as never);
    if (fair && fair.status !== 'running' && fair.status !== 'closed') b.update('fairs', fair.id, { status: 'running' });
  });
  if (input.receiptEmail) await queueReceiptEmail(store, sale);
  return sale;
}

/** Texte du ticket (e-mail, impression). Pas de mentions fiscales définitives : à faire valider. */
export function receiptText(store: LocalStore, s: PosSale): { subject: string; text: string } {
  const w = store.get('workshop', 'workshop');
  const name = workshopName(w);
  const lines = s.lines.map((l) => `${l.label} … ${eur(l.priceCents)}`);
  const text = [
    `${name}`,
    `Ticket ${s.number} — ${new Date(s.at).toLocaleString('fr-FR')}`,
    '',
    ...lines,
    ...(s.discountCents ? [`Remise … −${eur(s.discountCents)}`] : []),
    `Total … ${eur(s.totalCents)}`,
    `Réglé par : ${PAYMENT_LABEL[s.method].toLowerCase()}`,
    '',
    'Merci ! Une facture peut vous être remise sur demande.',
  ].join('\n');
  return { subject: `Votre ticket ${s.number} — ${name}`, text };
}

/** E-mail du ticket en file d'envoi (envoyé quand l'appareil est en ligne, par le traitement de l'`outbox`). */
export async function queueReceiptEmail(store: LocalStore, s: PosSale) {
  if (!s.receiptEmail) return;
  const { subject, text } = receiptText(store, s);
  await store.insert('outbox', { kind: 'email', payload: { template: 'pos_receipt', posSaleId: s.id, to: s.receiptEmail, subject, text }, status: 'pending', attempts: 0 } as never);
}

/** Jour civil local (AAAA-MM-JJ) d'un horodatage ISO. */
export const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Ticket annulé (il reste visible, barré ; voir `cancelPosSale`). */
export const isCancelled = (s: Pick<PosSale, 'cancelledAt'>) => !!s.cancelledAt;

/**
 * Clôture de journée : total par mode de paiement pour une date (et un salon), à rapprocher de la caisse.
 * Un ticket annulé le jour même ne compte pas ; un ticket d'un jour précédent annulé ce jour-là vient en moins
 * (`refunds`), comme au livre des recettes. `sales` = tous les tickets du jour, annulés compris (liste).
 */
export function daySummary(sales: PosSale[], date: string, fairId?: string) {
  const mine = sales.filter((s) => !s.deletedAt && (fairId === undefined || s.fairId === fairId));
  const all = mine.filter((s) => localDay(s.at) === date).sort((a, b) => b.at.localeCompare(a.at));
  const cancelledToday = (s: PosSale) => !!s.cancelledAt && localDay(s.cancelledAt) === date;
  const day = all.filter((s) => !cancelledToday(s));
  const refunds = mine.filter((s) => cancelledToday(s) && localDay(s.at) !== date);
  const byMethod = new Map<PaymentMethod, { count: number; totalCents: number }>();
  for (const s of day) {
    const m = byMethod.get(s.method) ?? { count: 0, totalCents: 0 };
    m.count++;
    m.totalCents += s.totalCents;
    byMethod.set(s.method, m);
  }
  for (const s of refunds) {
    const m = byMethod.get(s.method) ?? { count: 0, totalCents: 0 };
    m.totalCents -= s.totalCents;
    byMethod.set(s.method, m);
  }
  return {
    tickets: day.length,
    pieces: day.reduce((n, s) => n + s.lines.length, 0),
    totalCents: day.reduce((n, s) => n + s.totalCents, 0) - refunds.reduce((n, s) => n + s.totalCents, 0),
    discountCents: day.reduce((n, s) => n + s.discountCents, 0),
    byMethod: [...byMethod.entries()].map(([method, v]) => ({ method, ...v })),
    /** Tickets d'un jour précédent annulés ce jour-là (montant rendu). */
    refunds,
    cancelled: all.length - day.length,
    sales: all,
  };
}

// ------------------------------------------------------------------ annulation d'un ticket

export interface CancelPlan {
  /** Où revient chaque pièce : lot du salon (salon en cours) ou atelier (salon clos, vente hors salon). */
  pieces: { pieceId: string; ref: string; label: string; toLocationId: string; toName: string }[];
  /** La vente avait écrit au livre de police : une contre-écriture sera ajoutée. */
  registry: boolean;
}

/** Raison pour laquelle le ticket ne peut pas être annulé, ou `null`. */
export function cancelBlocker(store: LocalStore, s: PosSale): string | null {
  if (s.deletedAt) return 'Ticket introuvable.';
  if (s.cancelledAt) return `Le ticket ${s.number} est déjà annulé.`;
  if (s.channel === 'eshop') return 'Vente en ligne importée : elle se corrige depuis la boutique en ligne.';
  if (s.invoiceId) return 'Ce ticket a donné lieu à une facture : faites un avoir depuis la fiche facture.';
  const all = journal(store);
  for (const id of s.movementIds) {
    const m = all.find((x) => x.id === id);
    if (!m) return 'Mouvement de vente introuvable au journal.';
    if (all.some((x) => x.reverses === id)) return `La vente de ${s.lines.find((l) => l.pieceId === m.pieceId)?.label ?? 'cette pièce'} est déjà annulée au journal.`;
    if (m.pieceId && pieceLocation(all, m.pieceId) !== OUTSIDE) return `${store.get('pieces', m.pieceId)?.ref ?? 'Une pièce'} a déjà changé de place depuis la vente : corrigez depuis sa fiche.`;
  }
  return null;
}

/** Ce que l'annulation va écrire (aperçu pour la confirmation). */
export function planCancelPosSale(store: LocalStore, s: PosSale): CancelPlan {
  const fair = s.fairId ? store.get('fairs', s.fairId) : undefined;
  const fairOpen = fair && fair.status !== 'closed';
  const all = journal(store);
  const pieces = s.movementIds.flatMap((id) => {
    const m = all.find((x) => x.id === id);
    if (!m?.pieceId) return [];
    const p = store.get('pieces', m.pieceId);
    const back = m.fromLocationId === fair?.locationId && !fairOpen ? WORKSHOP : m.fromLocationId;
    const toName = back === fair?.locationId ? `le lot du salon ${fair!.name}` : back === WORKSHOP ? 'l’atelier' : (store.get('locations', back)?.name ?? 'son emplacement');
    return [{ pieceId: m.pieceId, ref: p?.ref ?? '', label: p?.label ?? 'Pièce', toLocationId: back, toName }];
  });
  const registry = store.all('registry').some((e) => !e.deletedAt && !e.reverses && s.movementIds.includes(e.movementId ?? ''));
  return { pieces, registry };
}

/**
 * Annule un ticket de caisse, sans rien effacer :
 * - contre-mouvement de chaque vente (la pièce revient d'où elle était partie : le lot du salon) et contre-écriture
 *   au livre de police pour chaque écriture de la vente (`reverseInBatch`, chaîne de la série de l'appareil) ;
 * - salon déjà clos (emplacement fermé) : la pièce est ensuite transférée à l'atelier ;
 * - le ticket garde son numéro et passe « Annulé » (`cancelledAt`) : il sort du bilan du salon et de la clôture,
 *   et l'encaissement sort des recettes par une ligne négative datée de l'annulation (comme le remboursement d'un avoir).
 * Tout dans un seul lot.
 */
export async function cancelPosSale(store: LocalStore, saleId: string, opts: { reason?: string; at?: Date } = {}): Promise<PosSale> {
  const s = store.get('posSales', saleId);
  if (!s) throw new Error('Ticket introuvable.');
  const err = cancelBlocker(store, s);
  if (err) throw new Error(err);
  const plan = planCancelPosSale(store, s);
  const at = (opts.at ?? new Date()).toISOString();
  const after = new Date(Date.parse(at) + 1).toISOString();
  const reason = opts.reason?.trim();
  const fair = s.fairId ? store.get('fairs', s.fairId) : undefined;
  let out!: PosSale;
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    const { movements } = reverseInBatch(b, store, s.movementIds, `ticket ${s.number} annulé${reason ? ` (${reason})` : ''}`, at);
    const moved: string[] = movements.map((m) => m.id);
    const toWorkshop = plan.pieces.filter((x) => fair && x.toLocationId === WORKSHOP && movements.some((m) => m.pieceId === x.pieceId && m.toLocationId === fair.locationId));
    if (toWorkshop.length) {
      const transfers = writeMovements(
        b,
        toWorkshop.map((x) => pieceMove(store.get('pieces', x.pieceId)!, 'transfer', fair!.locationId, WORKSHOP, { docType: 'pos', docId: s.id, note: `Ticket ${s.number} annulé — salon ${fair!.name} clos, retour à l’atelier` })),
        after,
      );
      moved.push(...transfers.map((m) => m.id));
    }
    out = b.update('posSales', s.id, { cancelledAt: at, ...(reason ? { cancelReason: reason } : {}), cancelMovementIds: moved });
  });
  return out;
}
