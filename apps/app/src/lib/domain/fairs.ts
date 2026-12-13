import { fairSummary, type FairSummary } from '@orfesync/consignment';
import { OUTSIDE, WORKSHOP, pieceLocation } from '@orfesync/stock';
import type { Fair, LocalStore, Piece } from '@orfesync/db-local';
import { ensureBaseLocations, journal, writeMovements } from './journal';
import { recordRegistry } from './registry';
import { nextDocNumber } from './numbering';
import { isAvailable, pieceCtx, pieceMove } from './consignments';
import { workshopFeesCents } from './stand';

export const FAIR_STATUS_LABEL: Record<Fair['status'], string> = {
  planned: 'À préparer',
  packed: 'Lot prêt',
  running: 'En cours',
  closed: 'Clos',
};

/** Crée un salon et son emplacement « Salon Y ». */
export async function createFair(store: LocalStore, input: { name: string; place?: string; startDate: string; endDate: string }): Promise<string> {
  let id = '';
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    id = b.newId();
    const loc = b.insert('locations', { kind: 'fair', name: input.name.trim(), refId: id, active: true } as never);
    b.insert('fairs', {
      id,
      number: nextDocNumber(store, 'SAL'),
      name: input.name.trim(),
      ...(input.place ? { place: input.place.trim() } : {}),
      startDate: input.startDate,
      endDate: input.endDate < input.startDate ? input.startDate : input.endDate,
      fees: [],
      locationId: loc.id,
      status: 'planned',
    } as never);
  });
  return id;
}

export async function updateFair(store: LocalStore, id: string, patch: Partial<Pick<Fair, 'name' | 'place' | 'startDate' | 'endDate' | 'fees' | 'notes'>>) {
  const f = store.get('fairs', id);
  if (!f) throw new Error('Salon introuvable.');
  await store.batch((b) => {
    b.update('fairs', id, patch);
    if (patch.name && patch.name !== f.name) b.update('locations', f.locationId, { name: patch.name });
  });
}

/** Pièces actuellement à l'emplacement du salon (calcul depuis le journal). */
export function fairPieceIds(store: LocalStore, fair: Fair): string[] {
  const all = journal(store);
  const ids = new Set(all.filter((m) => m.pieceId && m.toLocationId === fair.locationId).map((m) => m.pieceId!));
  return [...ids].filter((pid) => pieceLocation(all, pid) === fair.locationId);
}

/**
 * Salon créé par erreur : supprimable tant qu'il n'a ni pièce sur place, ni vente, ni relevé de stand
 * (undefined : il peut l'être). Les mouvements passés restent au journal.
 */
export function fairDeleteBlock(store: LocalStore, fair: Fair): string | undefined {
  if (fair.status === 'closed') return 'il est clos : son bilan reste consultable';
  if (fairPieceIds(store, fair).length) return 'des pièces sont encore au salon : faites d’abord l’inventaire de retour';
  if (store.all('posSales').some((s) => s.fairId === fair.id)) return 'des ventes y sont enregistrées';
  if (fair.statements?.length) return 'des relevés de stand ont été émis';
  return undefined;
}

/** Supprime un salon (son emplacement est seulement désactivé : l'historique des pièces garde son nom) ; `restore` le fait revenir. */
export async function deleteFair(store: LocalStore, fair: Fair, restore = false) {
  const deletedAt = restore ? undefined : new Date().toISOString();
  await store.batch((b) => {
    b.update('fairs', fair.id, { deletedAt } as never);
    if (fair.locationId) b.update('locations', fair.locationId, { active: restore } as never);
  });
}

/** Toutes les pièces passées par le salon (emportées un jour). */
export function fairPackedIds(store: LocalStore, fair: Fair): string[] {
  return [...new Set(journal(store).filter((m) => m.pieceId && m.toLocationId === fair.locationId && !m.reverses).map((m) => m.pieceId!))];
}

/** Préparer le lot : transferts atelier → salon. */
export async function packPieces(store: LocalStore, fairId: string, pieceIds: string[]) {
  const f = store.get('fairs', fairId);
  if (!f) throw new Error('Salon introuvable.');
  if (f.status === 'closed') throw new Error('Salon clos.');
  const pieces = pieceIds.map((pid) => store.get('pieces', pid)).filter((p): p is Piece => !!p);
  const busy = pieces.filter((p) => !isAvailable(store, p));
  if (busy.length) throw new Error(`Pièce(s) indisponible(s) à l'atelier : ${busy.map((p) => p.ref).join(', ')}.`);
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    const all = journal(store);
    writeMovements(b, pieces.map((p) => pieceMove(p, 'transfer', pieceLocation(all, p.id) ?? WORKSHOP, f.locationId, { docType: 'fair', docId: f.id, note: `Lot du salon ${f.name}` })));
    if (f.status === 'planned') b.update('fairs', fairId, { status: 'packed' });
  });
}

/** Retire une pièce du lot (avant ou pendant le salon) : retour à l'atelier. */
export async function unpackPiece(store: LocalStore, fairId: string, pieceId: string) {
  const f = store.get('fairs', fairId);
  const p = store.get('pieces', pieceId);
  if (!f || !p) throw new Error('Introuvable.');
  if (pieceLocation(journal(store), pieceId) !== f.locationId) throw new Error(`La pièce ${p.ref} n'est pas dans le lot.`);
  await store.batch((b) => {
    writeMovements(b, [pieceMove(p, 'transfer', f.locationId, WORKSHOP, { docType: 'fair', docId: f.id, note: `Retirée du lot du salon ${f.name}` })]);
  });
}

/** Retour du salon : pièces revenues à l'atelier, manquantes sorties du stock ; le salon est clos. */
export async function validateFairReturn(store: LocalStore, fairId: string, d: { returned: string[]; missing: string[] }) {
  const f = store.get('fairs', fairId);
  if (!f) throw new Error('Salon introuvable.');
  const now = new Date().toISOString();
  await store.batch((b) => {
    const back = d.returned.map((pid) => store.get('pieces', pid)).filter((p): p is Piece => !!p);
    writeMovements(b, back.map((p) => pieceMove(p, 'transfer', f.locationId, WORKSHOP, { docType: 'fair', docId: f.id, note: `Retour du salon ${f.name}` })), now);
    const lost = d.missing.map((pid) => store.get('pieces', pid)).filter((p): p is Piece => !!p);
    const moves = writeMovements(b, lost.map((p) => pieceMove(p, 'adjustment', f.locationId, OUTSIDE, { docType: 'fair', docId: f.id, note: `Manquante au retour du salon ${f.name}` })), now);
    recordRegistry(b, store, moves.map((m, i) => ({ movement: m, ctx: pieceCtx(lost[i]!, { kind: 'anonymous', name: f.name }, f.number) })));
    b.update('fairs', fairId, { status: 'closed', returnedIds: d.returned, missingIds: d.missing });
    b.update('locations', f.locationId, { active: false });
  });
}

/** Bilan d'un salon (CA, panier moyen, frais, marge, ventes par mode et par modèle). Tickets annulés exclus. */
export function fairReport(store: LocalStore, fair: Fair): FairSummary {
  const sales = store.all('posSales').filter((s) => s.fairId === fair.id && !s.deletedAt && !s.cancelledAt);
  const costByPiece: Record<string, number> = {};
  const modelOf = new Map<string, string>();
  for (const s of sales) for (const l of s.lines) {
    const p = store.get('pieces', l.pieceId);
    if (p?.costCents !== undefined) costByPiece[l.pieceId] = p.costCents;
    if (p?.modelId) modelOf.set(l.pieceId, p.modelId);
  }
  return fairSummary({
    sales: sales.flatMap((s) => splitTotal(s.lines.map((l) => l.priceCents), s.totalCents).map((priceCents, i) => ({ pieceId: s.lines[i]!.pieceId, priceCents, method: s.method }))),
    // Stand partagé : seule la part de l'atelier (docs/14_STAND_PARTAGE.md §8).
    fees: [{ amountCents: workshopFeesCents(store, fair) }],
    costByPiece,
    modelOf: (pid) => modelOf.get(pid),
  });
}

/**
 * Répartit un total (après remise) sur des lignes, au prorata des prix, en centimes entiers :
 * la somme des parts vaut exactement le total.
 */
export function splitTotal(prices: number[], total: number): number[] {
  const sum = prices.reduce((s, p) => s + p, 0);
  if (!prices.length) return [];
  if (sum <= 0) return prices.map((_, i) => (i === 0 ? total : 0));
  const parts = prices.map((p) => Math.floor((p * total) / sum));
  let rest = total - parts.reduce((s, p) => s + p, 0);
  for (let i = 0; rest > 0; i = (i + 1) % parts.length, rest--) parts[i] = parts[i]! + 1;
  return parts;
}
