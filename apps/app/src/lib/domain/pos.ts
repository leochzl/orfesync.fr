import { OUTSIDE, WORKSHOP, pieceLocation, type PaymentMethod } from '@orfesync/stock';
import type { LocalStore, Piece, PosSale } from '@orfesync/db-local';
import { workshopName } from './workshop';
import { journal, writeMovements } from './journal';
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

/** Clôture de journée : total par mode de paiement pour une date (et un salon). */
export function daySummary(sales: PosSale[], date: string, fairId?: string) {
  const day = sales.filter((s) => !s.deletedAt && localDay(s.at) === date && (fairId === undefined || s.fairId === fairId));
  const byMethod = new Map<PaymentMethod, { count: number; totalCents: number }>();
  for (const s of day) {
    const m = byMethod.get(s.method) ?? { count: 0, totalCents: 0 };
    m.count++;
    m.totalCents += s.totalCents;
    byMethod.set(s.method, m);
  }
  return {
    tickets: day.length,
    pieces: day.reduce((n, s) => n + s.lines.length, 0),
    totalCents: day.reduce((n, s) => n + s.totalCents, 0),
    discountCents: day.reduce((n, s) => n + s.discountCents, 0),
    byMethod: [...byMethod.entries()].map(([method, v]) => ({ method, ...v })),
    sales: day,
  };
}
