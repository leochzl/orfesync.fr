import {
  addPieces,
  activeDeclarations,
  canTransition,
  netPriceCents,
  settlementLines,
  canRestoreDraft,
  restoreDraft,
  transition,
  type ConsignmentTerms,
  type SaleDeclaration,
} from '@orfesync/consignment';
import { OUTSIDE, WORKSHOP, pieceLocation, pieceStatus, type Movement, type MovementNature } from '@orfesync/stock';
import { isPrecious } from '@orfesync/metals';
import type { CounterpartySnapshot } from '@orfesync/registry';
import type { BatchWriter, Client, ConsignmentRecord, InvoiceRecord, LocalStore, MovementRecord, Piece } from '@orfesync/db-local';
import { ensureBaseLocations, journal, writeMovements, type NewMovement } from './journal';
import { deviceLetter, recordRegistry } from './registry';
import { nextDocNumber } from './numbering';

/* ------------------------------------------------------------------ pièces et mouvements (communs dépôts / salons / caisse) */

/** Texte affiché pour une pièce : « Triple lien T54 (LIC-26A-0137) ». */
export const pieceTitle = (p: Pick<Piece, 'label' | 'ref'>) => `${p.label} (${p.ref})`;

/** Mouvement d'une pièce suivie à l'unité (qty 1), avec métal, titre et poids pour le livre de police. */
export function pieceMove(piece: Piece, nature: MovementNature, from: string, to: string, extra: Partial<NewMovement> = {}): NewMovement {
  const metal = piece.metal && (!isPrecious(piece.metal) || piece.fineness !== undefined) ? piece.metal : undefined;
  return {
    nature,
    pieceId: piece.id,
    qty: 1,
    fromLocationId: from,
    toLocationId: to,
    ...(piece.realWeightMg !== undefined ? { weightMg: piece.realWeightMg } : {}),
    ...(metal ? { metal } : {}),
    ...(metal && piece.fineness !== undefined ? { fineness: piece.fineness } : {}),
    ...extra,
  } as NewMovement;
}

/** Contre-mouvement (champs du mouvement seulement, sens inversé). */
export function reverseOf(m: MovementRecord, note: string): NewMovement {
  const { id, at: _at, createdAt: _c, updatedAt: _u, hlc: _h, deviceId: _d, deletedAt: _x, ...rest } = m;
  return { ...(rest as Omit<Movement, 'id' | 'at'>), fromLocationId: m.toLocationId, toLocationId: m.fromLocationId, reverses: id, note };
}

/** Vrai si le mouvement a déjà un contre-mouvement. */
const isReversed = (all: MovementRecord[], id: string) => all.some((m) => m.reverses === id);

export const shopSnapshot = (shop: Client | undefined): CounterpartySnapshot => {
  if (!shop) return { kind: 'shop', name: 'Boutique' };
  const address = [shop.address?.line1, shop.address?.postalCode, shop.address?.city].filter(Boolean).join(' ') || undefined;
  return { kind: 'shop', name: [shop.firstName, shop.name].filter(Boolean).join(' '), ...(address ? { address } : {}) };
};

export const pieceCtx = (piece: Piece, counterparty: CounterpartySnapshot, docRef?: string) => ({
  designation: pieceTitle(piece),
  counterparty,
  ...(docRef ? { docRef } : {}),
});

/** Statut courant d'une pièce (calculé depuis le journal). */
export function currentStatus(store: LocalStore, pieceId: string) {
  return pieceStatus(journal(store), pieceId, store.all('locations'));
}

/** Pièce disponible à l'atelier (ni en dépôt, ni au salon, ni vendue, ni réservée). */
export function isAvailable(store: LocalStore, piece: Piece): boolean {
  return !piece.deletedAt && !piece.reservedFor && currentStatus(store, piece.id) === 'workshop';
}

/* ------------------------------------------------------------------ emplacements */

/** Emplacement « boutique » du dépositaire (un par boutique, refId = client). Créé au besoin dans le lot. */
export function shopLocationId(b: BatchWriter, store: LocalStore, shop: Client): string {
  ensureBaseLocations(b, store);
  const cur = store.all('locations').find((l) => l.kind === 'shop' && l.refId === shop.id);
  if (cur) {
    if (!cur.active) b.update('locations', cur.id, { active: true });
    return cur.id;
  }
  return b.insert('locations', { kind: 'shop', name: shop.name, refId: shop.id, active: true } as never).id;
}

/* ------------------------------------------------------------------ dépositaire */

export const DEFAULT_TERMS: ConsignmentTerms = { mode: 'commission', ratePct: 40 };
export const DEFAULT_DAYS = 90;

export const termsLabel = (t: ConsignmentTerms) => (t.mode === 'commission' ? `Commission ${String(t.ratePct).replace('.', ',')} % du prix public` : 'Prix pro fixe');

/** Boutique dépositaire minimale (client B2B), créée depuis la préparation d'un dépôt. */
export async function createShop(store: LocalStore, input: { name: string; email?: string; terms: ConsignmentTerms; defaultDays: number; conditions?: string }): Promise<Client> {
  return store.insert('clients', {
    kind: 'b2b',
    name: input.name.trim(),
    ...(input.email ? { email: input.email.trim() } : {}),
    consignment: { terms: input.terms, defaultDays: input.defaultDays, statementEvery: 'on_demand', ...(input.conditions ? { conditions: input.conditions } : {}) },
  } as never);
}

/* ------------------------------------------------------------------ dépôt : préparation */

const addDays = (iso: string, n: number) => new Date(Date.parse(iso.slice(0, 10) + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export { addDays };

const toDeposited = (p: Piece, at: string, addendum: number): ConsignmentRecord['pieces'][number] => ({
  pieceId: p.id,
  ref: p.ref,
  pricePublicCents: p.pricePublicCents,
  priceProCents: p.priceProCents,
  addedAt: at,
  addendum,
});

export interface DraftInput {
  shopId: string;
  startDate: string;
  dueDate: string;
  terms: ConsignmentTerms;
  conditions?: string;
  pieceIds: string[];
}

/** Crée un dépôt en brouillon (aucun mouvement : les pièces restent à l'atelier jusqu'à la signature). */
export async function createDraft(store: LocalStore, input: DraftInput): Promise<string> {
  const shop = store.get('clients', input.shopId);
  if (!shop) throw new Error('Boutique introuvable.');
  const now = new Date().toISOString();
  let id = '';
  await store.batch((b) => {
    const locationId = shopLocationId(b, store, shop);
    const pieces = input.pieceIds.map((pid) => store.get('pieces', pid)).filter((p): p is Piece => !!p);
    const rec = b.insert('consignments', {
      number: nextDocNumber(store, 'DEP'),
      shopId: shop.id,
      locationId,
      startDate: input.startDate,
      dueDate: input.dueDate,
      terms: input.terms,
      status: 'draft',
      pieces: pieces.map((p) => toDeposited(p, now, 0)),
      declarations: [],
      returnedIds: [],
      missingIds: [],
      ...(input.conditions ? { conditions: input.conditions } : {}),
    } as never);
    id = rec.id;
  });
  return id;
}

/** Met à jour un brouillon (conditions, dates, pièces). Les prix sont repris des pièces à chaque enregistrement. */
export async function updateDraft(store: LocalStore, id: string, input: Partial<DraftInput>) {
  const c = store.get('consignments', id);
  if (!c || c.status !== 'draft') throw new Error('Seul un brouillon se modifie.');
  const now = new Date().toISOString();
  const patch: Partial<ConsignmentRecord> = {};
  if (input.startDate) patch.startDate = input.startDate;
  if (input.dueDate) patch.dueDate = input.dueDate;
  if (input.terms) patch.terms = input.terms;
  if (input.conditions !== undefined) patch.conditions = input.conditions;
  if (input.pieceIds) {
    const keep = new Map(c.pieces.map((p) => [p.pieceId, p]));
    patch.pieces = input.pieceIds
      .map((pid) => store.get('pieces', pid))
      .filter((p): p is Piece => !!p)
      .map((p) => ({ ...toDeposited(p, keep.get(p.id)?.addedAt ?? now, 0) }));
  }
  await store.batch((b) => {
    if (input.shopId && input.shopId !== c.shopId) {
      const shop = store.get('clients', input.shopId);
      if (!shop) throw new Error('Boutique introuvable.');
      patch.shopId = shop.id;
      patch.locationId = shopLocationId(b, store, shop);
    }
    b.update('consignments', id, patch);
  });
}

/** Transferts atelier → boutique (+ livre de police si le paramètre « dépôt au livre » est actif). */
function transferToShop(b: BatchWriter, store: LocalStore, c: ConsignmentRecord, pieces: Piece[], at: string) {
  const all = journal(store);
  const shop = shopSnapshot(store.get('clients', c.shopId));
  const items = pieces.map((p) => {
    const from = pieceLocation(all, p.id) ?? WORKSHOP;
    if (from === c.locationId) throw new Error(`La pièce ${p.ref} est déjà dans cette boutique.`);
    if (from === OUTSIDE) throw new Error(`La pièce ${p.ref} n'est plus en stock.`);
    return { p, from };
  });
  const moves = writeMovements(
    b,
    items.map(({ p, from }) => pieceMove(p, 'transfer', from, c.locationId, { docType: 'consignment', docId: c.id, note: `Dépôt ${c.number}` })),
    at,
  );
  recordRegistry(b, store, moves.map((m, i) => ({ movement: m, ctx: { ...pieceCtx(items[i]!.p, shop, c.number), transfer: { toShop: true } } })));
}

/** Signature du bon : le dépôt passe « en cours » et les pièces partent à la boutique. */
export async function signConsignment(store: LocalStore, id: string, sig: { blobId?: string; by: string }) {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  if (!c.pieces.length) throw new Error('Ajoutez au moins une pièce avant de signer.');
  const pieces = c.pieces.map((d) => store.get('pieces', d.pieceId)).filter((p): p is Piece => !!p);
  const busy = pieces.filter((p) => !isAvailable(store, p));
  if (busy.length) throw new Error(`Pièce(s) indisponible(s) à l'atelier : ${busy.map((p) => p.ref).join(', ')}.`);
  const now = new Date().toISOString();
  const next = transition(c, 'active');
  await store.batch((b) => {
    transferToShop(b, store, c, pieces, now);
    b.update('consignments', id, {
      status: next.status,
      pieces: c.pieces.map((d) => ({ ...d, addedAt: now })),
      signature: { ...(sig.blobId ? { blobId: sig.blobId } : {}), signedAt: now, by: sig.by.trim() },
    });
  });
}

/** Réassort : avenant (numéro suivant) + transferts. */
export async function restock(store: LocalStore, id: string, pieceIds: string[]) {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  const pieces = pieceIds.map((pid) => store.get('pieces', pid)).filter((p): p is Piece => !!p);
  const busy = pieces.filter((p) => !isAvailable(store, p));
  if (busy.length) throw new Error(`Pièce(s) indisponible(s) à l'atelier : ${busy.map((p) => p.ref).join(', ')}.`);
  const now = new Date().toISOString();
  const next = addPieces(c, pieces.map((p) => toDeposited(p, now, 0)), now);
  await store.batch((b) => {
    if (c.status === 'active') transferToShop(b, store, c, pieces, now);
    b.update('consignments', id, { pieces: next.pieces });
  });
}

/** Retire une pièce d'un brouillon. */
export async function removeFromDraft(store: LocalStore, id: string, pieceId: string) {
  const c = store.get('consignments', id);
  if (!c || c.status !== 'draft') throw new Error('Seul un brouillon se modifie.');
  await store.update('consignments', id, { pieces: c.pieces.filter((p) => p.pieceId !== pieceId) });
}

export async function cancelDraft(store: LocalStore, id: string) {
  const c = store.get('consignments', id);
  if (!c || c.status !== 'draft') throw new Error('Seul un brouillon s’annule ; un dépôt en cours se clôt par un retour.');
  await store.update('consignments', id, { status: transition(c, 'cancelled').status });
}

/** Mouvements de stock rattachés à un dépôt (un brouillon n'en a aucun). */
export const consignmentMovementCount = (store: LocalStore, id: string) => store.all('movements').filter((m) => m.docId === id && !m.deletedAt).length;

/** Le dépôt annulé peut-il redevenir brouillon (jamais signé, aucun mouvement) ? */
export function canRestoreCancelledDraft(store: LocalStore, c: ConsignmentRecord) {
  return canRestoreDraft(c, consignmentMovementCount(store, c.id));
}

/** Rétablit un brouillon annulé tel qu'il était (pièces, dates, conditions). Aucun mouvement à défaire. */
export async function restoreCancelledDraft(store: LocalStore, id: string) {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  await store.update('consignments', id, { status: restoreDraft(c, consignmentMovementCount(store, id)).status });
}

/* ------------------------------------------------------------------ ventes déclarées */

/** Vente d'une pièce en dépôt : mouvement `sale` boutique → hors stock + livre de police (dans le lot `b`). */
export function writeConsignmentSale(b: BatchWriter, store: LocalStore, c: ConsignmentRecord, pieceId: string, saleAt: string) {
  const piece = store.get('pieces', pieceId);
  const dep = c.pieces.find((p) => p.pieceId === pieceId);
  if (!piece || !dep) throw new Error('Pièce absente de ce dépôt.');
  const loc = pieceLocation(journal(store), pieceId);
  if (loc !== c.locationId) throw new Error(`La pièce ${piece.ref} n'est pas (ou plus) dans la boutique.`);
  const at = saleAt < dep.addedAt ? dep.addedAt : saleAt;
  const [m] = writeMovements(b, [pieceMove(piece, 'sale', c.locationId, OUTSIDE, { totalPriceCents: netPriceCents(dep, c.terms), docType: 'consignment', docId: c.id, note: `Vendue en boutique — dépôt ${c.number}` })], at);
  recordRegistry(b, store, [{ movement: m!, ctx: pieceCtx(piece, shopSnapshot(store.get('clients', c.shopId)), c.number) }]);
}

/** Contre-mouvement de la vente d'une pièce de ce dépôt (et contre-écriture au livre). */
export function reverseConsignmentSale(b: BatchWriter, store: LocalStore, c: ConsignmentRecord, pieceId: string, note: string, at = new Date().toISOString()) {
  const all = journal(store);
  const sale = [...all].reverse().find((m) => m.pieceId === pieceId && m.nature === 'sale' && m.docId === c.id && !m.reverses && !isReversed(all, m.id));
  if (!sale) return;
  const [rev] = writeMovements(b, [reverseOf(sale, note)], at);
  const piece = store.get('pieces', pieceId);
  const entry = store.all('registry').find((e) => e.movementId === sale.id && !e.reverses);
  if (piece && entry) recordRegistry(b, store, [{ movement: rev!, ctx: { ...pieceCtx(piece, shopSnapshot(store.get('clients', c.shopId)), c.number), reversesEntryId: entry.id } }]);
}

/** Relevé saisi par la créatrice (ou vente constatée au retour) : déclaration + vente. */
export async function declareSale(store: LocalStore, id: string, pieceId: string, date: string, source: SaleDeclaration['source'] = 'statement') {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  if (c.status !== 'active' && c.status !== 'returning') throw new Error('Le dépôt n’est pas en cours.');
  if (activeDeclarations(c.declarations).some((d) => d.pieceId === pieceId)) throw new Error('Cette pièce est déjà déclarée vendue.');
  const now = new Date().toISOString();
  await store.batch((b) => {
    writeConsignmentSale(b, store, c, pieceId, date.length === 10 ? `${date}T12:00:00.000Z` : date);
    b.update('consignments', id, { declarations: [...c.declarations, { pieceId, at: now, source }] });
  });
}

/** Annule une déclaration (erreur de saisie, vente annulée) : contre-mouvement, la pièce revient « en boutique ». */
export async function cancelSale(store: LocalStore, id: string, pieceId: string) {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  const now = new Date().toISOString();
  await store.batch((b) => {
    reverseConsignmentSale(b, store, c, pieceId, `Vente annulée — dépôt ${c.number}`);
    b.update('consignments', id, { declarations: c.declarations.map((d) => (d.pieceId === pieceId && !d.cancelledAt ? { ...d, cancelledAt: now } : d)) });
  });
}

/* ------------------------------------------------------------------ retour */

export async function startReturn(store: LocalStore, id: string) {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  if (c.status === 'returning') return;
  await store.update('consignments', id, { status: transition(c, 'returning').status });
}

export interface ReturnDecision {
  /** Pièces revenues (scannées). */
  returned: string[];
  /** Pièces déclarées vendues mais revenues : déclaration annulée. */
  conflicts: string[];
  /** Pièces non revenues que la boutique dit avoir vendues sans les déclarer. */
  soldAtReturn: string[];
  /** Pièces ni revenues ni vendues. */
  missing: string[];
  unexpected: string[];
}

/** Valide le retour : transferts boutique → atelier, ventes non déclarées, manquantes ; le dépôt est clos. */
export async function validateReturn(store: LocalStore, id: string, d: ReturnDecision) {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  if (!canTransition(c.status === 'active' ? 'returning' : c.status, 'closed')) throw new Error('Ce dépôt n’attend pas de retour.');
  const now = new Date().toISOString();
  const later = new Date(Date.parse(now) + 1).toISOString(); // après les contre-mouvements, ordre du journal sans ambiguïté
  const shop = shopSnapshot(store.get('clients', c.shopId));
  await store.batch((b) => {
    let declarations = c.declarations;
    // 1. Déclarations erronées : contre-mouvement de la vente (la pièce revient en boutique, puis à l'atelier).
    for (const pid of d.conflicts) {
      reverseConsignmentSale(b, store, c, pid, `Déclaration erronée, pièce revenue — dépôt ${c.number}`, now);
      declarations = declarations.map((x) => (x.pieceId === pid && !x.cancelledAt ? { ...x, cancelledAt: now } : x));
    }
    // 2. Pièces revenues.
    const back = d.returned.map((pid) => store.get('pieces', pid)).filter((p): p is Piece => !!p);
    const moves = writeMovements(b, back.map((p) => pieceMove(p, 'transfer', c.locationId, WORKSHOP, { docType: 'consignment', docId: c.id, note: `Retour du dépôt ${c.number}` })), later);
    recordRegistry(b, store, moves.map((m, i) => ({ movement: m, ctx: { ...pieceCtx(back[i]!, shop, c.number), transfer: { fromShop: true } } })));
    // 3. Vendues non déclarées.
    for (const pid of d.soldAtReturn) {
      writeConsignmentSale(b, store, c, pid, now);
      declarations = [...declarations, { pieceId: pid, at: now, source: 'return' }];
    }
    // 4. Manquantes : sortie « manquante » (ajustement), à régler avec la boutique.
    const lost = d.missing.map((pid) => store.get('pieces', pid)).filter((p): p is Piece => !!p);
    const lostMoves = writeMovements(b, lost.map((p) => pieceMove(p, 'adjustment', c.locationId, OUTSIDE, { docType: 'consignment', docId: c.id, note: `Manquante au retour du dépôt ${c.number}` })), now);
    recordRegistry(b, store, lostMoves.map((m, i) => ({ movement: m, ctx: pieceCtx(lost[i]!, shop, c.number) })));
    b.update('consignments', id, {
      status: 'closed',
      declarations,
      returnedIds: d.returned,
      missingIds: d.missing,
      unexpectedRefs: d.unexpected,
      returnedAt: now,
    });
  });
}

/* ------------------------------------------------------------------ règlement */

/** Brouillon de facture de règlement au prix net (émission et numérotation : module Factures). */
export async function createSettlementInvoice(store: LocalStore, id: string, opts: { includeMissing?: boolean } = {}): Promise<string> {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  const existing = c.settlementInvoiceId ? store.get('invoices', c.settlementInvoiceId) : undefined;
  if (existing && existing.status !== 'cancelled') return existing.id;
  const sold = new Set(activeDeclarations(c.declarations).map((x) => x.pieceId));
  if (opts.includeMissing) for (const m of c.missingIds) sold.add(m);
  const deposited = c.pieces.filter((p) => sold.has(p.pieceId));
  if (!deposited.length) throw new Error('Aucune pièce vendue à facturer.');
  const pieces = new Map(deposited.map((p) => [p.pieceId, store.get('pieces', p.pieceId)]));
  const lines = settlementLines(
    deposited.map((p) => {
      const piece = pieces.get(p.pieceId);
      return { ...p, ...(piece?.realWeightMg !== undefined ? { weightMg: piece.realWeightMg } : {}), ...(piece?.fineness !== undefined ? { fineness: piece.fineness } : {}) };
    }),
    c.terms,
    c.number,
  ).map((l) => {
    const piece = pieces.get(l.pieceId);
    const missing = c.missingIds.includes(l.pieceId);
    return { ...l, label: `${piece ? pieceTitle(piece) : l.label.split(' — ')[0]} — ${missing ? 'manquante, ' : ''}dépôt n° ${c.number}` };
  });
  const shop = store.get('clients', c.shopId);
  let invoiceId = '';
  await store.batch((b) => {
    const inv = b.insert('invoices', {
      kind: 'invoice',
      series: deviceLetter(store),
      status: 'draft',
      clientId: c.shopId,
      ...(shop ? { clientSnapshot: { name: shop.name, ...(shop.address ? { address: shop.address } : {}), ...(shop.siret ? { siret: shop.siret } : {}), ...(shop.tvaIntra ? { tvaIntra: shop.tvaIntra } : {}), ...(shop.email ? { email: shop.email } : {}), b2b: true } } : {}),
      lines: lines.map((l) => ({ label: l.label, nature: l.nature, qty: l.qty, unitPriceCents: l.unitPriceCents, pieceId: l.pieceId, ...(l.weightMg !== undefined ? { weightMg: l.weightMg } : {}), ...(l.fineness !== undefined ? { fineness: l.fineness } : {}) })),
      payments: [],
      consignmentId: c.id,
      note: `Règlement du dépôt n° ${c.number} (${termsLabel(c.terms).toLowerCase()}).`,
    } satisfies Omit<InvoiceRecord, 'id' | 'createdAt' | 'updatedAt' | 'hlc' | 'deviceId'> as never);
    invoiceId = inv.id;
    b.update('consignments', id, { settlementInvoiceId: inv.id });
  });
  return invoiceId;
}

/* ------------------------------------------------------------------ lecture */

/** Pièce du dépôt enrichie (pièce du catalogue, prix net, état). */
export type DepositRow = ConsignmentRecord['pieces'][number] & { piece?: Piece; netCents: number; state: 'deposit' | 'sold' | 'returned' | 'missing' | 'draft'; declaration?: SaleDeclaration };

export function depositRows(c: ConsignmentRecord, pieces: Map<string, Piece>): DepositRow[] {
  const decl = new Map(activeDeclarations(c.declarations).map((d) => [d.pieceId, d]));
  const returned = new Set(c.returnedIds);
  const missing = new Set(c.missingIds);
  return c.pieces.map((p) => ({
    ...p,
    piece: pieces.get(p.pieceId),
    netCents: netPriceCents(p, c.terms),
    declaration: decl.get(p.pieceId),
    state: c.status === 'draft' ? 'draft' : returned.has(p.pieceId) ? 'returned' : decl.has(p.pieceId) ? 'sold' : missing.has(p.pieceId) ? 'missing' : 'deposit',
  }));
}

/* ------------------------------------------------------------------ à faire (liste et fiche, docs/13_ERGONOMIE.md §0 et §5) */

/** Prochaine action d'un dépôt, calculée (jamais saisie). Ordre = priorité. */
export type ConsignmentTodoKind = 'overdue' | 'returning' | 'to_invoice' | 'due_soon' | 'draft' | 'no_portal';

export interface ConsignmentTodo {
  kind: ConsignmentTodoKind;
  label: string;
  tone: 'danger' | 'warning' | 'primary' | 'neutral';
  /** 0 = le plus urgent. */
  rank: number;
}

/** Jours avant l'échéance à partir desquels le retour est « à préparer » (même seuil que Ma journée). */
export const DUE_SOON_DAYS = 14;

/**
 * Ce qui attend la créatrice pour ce dépôt :
 * échu → récupérer ; retour commencé → le finir ; clos avec ventes (ou manquantes) sans facture → facturer ;
 * échéance sous 14 j → préparer le retour ; brouillon → faire signer ; en cours sans portail → l'envoyer.
 * `hasInvoice` : facture de règlement existante et non annulée (par défaut : lien présent).
 */
export function consignmentTodo(
  c: Pick<ConsignmentRecord, 'status' | 'portalPublished' | 'settlementInvoiceId' | 'missingIds'> & Partial<Pick<ConsignmentRecord, 'catalogUrl' | 'catalogSentAt'>>,
  st: { daysToDue: number; sold: unknown[] },
  hasInvoice = !!c.settlementInvoiceId,
): ConsignmentTodo | null {
  if (c.status === 'active' && st.daysToDue < 0) return { kind: 'overdue', label: 'Échu : à récupérer', tone: 'danger', rank: 0 };
  if (c.status === 'returning') return { kind: 'returning', label: 'Retour à terminer', tone: 'warning', rank: 1 };
  if (c.status === 'closed' && !hasInvoice && (st.sold.length > 0 || c.missingIds.length > 0)) return { kind: 'to_invoice', label: 'À facturer', tone: 'warning', rank: 2 };
  if (c.status === 'active' && st.daysToDue <= DUE_SOON_DAYS) return { kind: 'due_soon', label: 'Retour à préparer', tone: 'warning', rank: 3 };
  if (c.status === 'draft') return { kind: 'draft', label: 'À faire signer', tone: 'primary', rank: 4 };
  if (c.status === 'active' && !c.portalPublished && !c.catalogUrl && !c.catalogSentAt) return { kind: 'no_portal', label: 'Catalogue à envoyer', tone: 'neutral', rank: 5 };
  return null;
}
