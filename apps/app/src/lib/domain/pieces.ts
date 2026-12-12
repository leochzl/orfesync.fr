import { isPrecious, type Fineness, type Metal } from '@orfesync/metals';
import { OUTSIDE, activeMovements, pieceFoundMovements, pieceLocation, pieceQty, pieceStatus, sortMovements, validateMovement, type Location, type Movement, type PieceStatus } from '@orfesync/stock';
import { appendEntry, reversalDraft, reversedIds, type RegistryEntry } from '@orfesync/registry';
import type { LocalStore, Piece } from '@orfesync/db-local';
import { deviceLetter, registryEntries } from './registry';
import { ensureBaseLocations, journal, writeMovements } from './journal';
import { nextPieceRef } from './numbering';
import { labelState } from './labels';

/** Préfixe du contenu des QR de pièces (docs/4_UI_UX.md §7) : court, lisible hors ligne, sans URL publique. */
export const PIECE_QR_PREFIX = 'ofs:p:';

/** Contenu du QR d'une pièce : `ofs:p:{ref}`. */
export const pieceQrPayload = (ref: string) => `${PIECE_QR_PREFIX}${ref}`;

/**
 * Référence lue dans un code : accepte `ofs:p:REF`, la référence brute (saisie manuelle, casse indifférente)
 * ou une adresse qui se termine par la référence. `null` si vide.
 */
export function parsePieceCode(text: string): string | null {
  let s = (text ?? '').trim();
  if (!s) return null;
  if (s.toLowerCase().startsWith(PIECE_QR_PREFIX)) s = s.slice(PIECE_QR_PREFIX.length);
  else if (/^https?:\/\//i.test(s)) s = s.replace(/[?#].*$/, '').split('/').filter(Boolean).at(-1) ?? '';
  s = s.trim().toUpperCase().replace(/\s+/g, '');
  return s || null;
}

/** Pièce correspondant à un code scanné ou saisi (`ofs:p:REF` ou la référence brute). */
export function pieceByCode(store: LocalStore, text: string): Piece | undefined {
  const ref = parsePieceCode(text);
  if (!ref) return undefined;
  return store.all('pieces').find((p) => !p.deletedAt && p.ref.toUpperCase() === ref);
}

/**
 * Métal et titre à porter sur un mouvement : un métal précieux exige un titre (validateMovement) ;
 * sans titre connu, le métal est omis plutôt que de bloquer l'écriture.
 */
export function movementMetal(metal: Metal | undefined, fineness: Fineness | undefined): { metal?: Metal; fineness?: Fineness } {
  if (!metal) return {};
  if (isPrecious(metal) && !fineness) return {};
  return fineness ? { metal, fineness } : { metal };
}

/** Préfixe de référence d'un modèle : réglé sur le modèle, sinon initiales du nom (« Triple lien » → « TL »). */
export function refPrefixFor(model: { name: string; refPrefix?: string } | undefined): string {
  if (model?.refPrefix?.trim()) return model.refPrefix.trim().toUpperCase();
  const words = (model?.name ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter((w) => w.length > 1 || /\d/.test(w));
  if (!words.length) return 'P';
  if (words.length === 1) return words[0]!.slice(0, 3);
  return words.map((w) => w[0]).join('').slice(0, 4);
}

/**
 * `n` références consécutives et uniques pour ce préfixe (même lot), à partir de la prochaine libre.
 * Format de `nextPieceRef` : PRÉFIXE-AA{série}-0001.
 */
export function pieceRefs(store: LocalStore, prefix: string, n: number, at = new Date()): string[] {
  if (n <= 0) return [];
  const first = nextPieceRef(store, prefix, at);
  const i = first.lastIndexOf('-');
  const head = first.slice(0, i + 1);
  const start = Number(first.slice(i + 1));
  return Array.from({ length: n }, (_, k) => `${head}${String(start + k).padStart(4, '0')}`);
}

/** Statut affiché : le statut du journal, ou « réservée » pour une pièce réservée encore en stock. */
export type PieceDisplayStatus = PieceStatus | 'reserved';

export const PIECE_STATUS_LABEL: Record<PieceDisplayStatus, string> = {
  workshop: 'À l’atelier',
  consigned: 'En dépôt',
  fair: 'Au salon',
  client: 'Chez la cliente',
  assay: 'À la garantie',
  sold: 'Vendue',
  missing: 'Manquante',
  unknown: 'Sortie du stock',
  reserved: 'Réservée',
};

export const PIECE_STATUS_TONE: Record<PieceDisplayStatus, 'neutral' | 'primary' | 'success' | 'warning' | 'danger'> = {
  workshop: 'neutral',
  consigned: 'primary',
  fair: 'primary',
  client: 'primary',
  assay: 'warning',
  sold: 'success',
  missing: 'danger',
  unknown: 'neutral',
  reserved: 'warning',
};

export interface PieceState {
  status: PieceDisplayStatus;
  /** Emplacement actuel (arrivée du dernier mouvement effectif). */
  locationId?: string;
  /** Exemplaires en stock (1 ou 0 pour une pièce suivie à l'unité ; série : reste). */
  qty: number;
  inStock: boolean;
  /** Dernier mouvement effectif : date d'arrivée à l'emplacement actuel et document d'origine (dépôt, salon, facture). */
  last?: Pick<Movement, 'at' | 'nature' | 'docType' | 'docId'>;
}

/** État d'une pièce calculé à partir du journal (jamais saisi). */
export function pieceState(movements: readonly Movement[], piece: Pick<Piece, 'id' | 'reservedAt'>, locations: readonly Location[]): PieceState {
  const base = pieceStatus(movements, piece.id, locations);
  const locationId = pieceLocation(movements, piece.id);
  const qty = pieceQty(movements, piece.id);
  const inStock = locationId !== undefined && locationId !== OUTSIDE && qty > 0;
  const status: PieceDisplayStatus = base === 'workshop' && piece.reservedAt ? 'reserved' : base;
  const lastMove = sortMovements(activeMovements(movements.filter((m) => m.pieceId === piece.id))).at(-1);
  const last = lastMove ? { at: lastMove.at, nature: lastMove.nature, docType: lastMove.docType, docId: lastMove.docId } : undefined;
  return { status, locationId, qty, inStock, last };
}

/** États de toutes les pièces en une passe (listes). */
export function pieceStates(movements: readonly Movement[], pieces: readonly Piece[], locations: readonly Location[]): Map<string, PieceState> {
  const byPiece = new Map<string, Movement[]>();
  for (const m of movements) {
    if (!m.pieceId) continue;
    (byPiece.get(m.pieceId) ?? byPiece.set(m.pieceId, []).get(m.pieceId)!).push(m);
  }
  const out = new Map<string, PieceState>();
  for (const p of pieces) out.set(p.id, pieceState(byPiece.get(p.id) ?? [], p, locations));
  return out;
}

// ---------------------------------------------------------------- liste et fiche (docs/13_ERGONOMIE.md)

/** Vues de la liste des pièces (`?statut=`) : regroupements, puis statuts du journal. */
export type PieceFilter = 'stock' | 'all' | 'etiquettes' | PieceDisplayStatus;

/** La pièce entre-t-elle dans la vue ? `etiquettes` : en stock et étiquette jamais imprimée ou prix changé. */
export function pieceInFilter(filter: string, piece: Pick<Piece, 'labelPrintedAt' | 'labelPriceCents' | 'pricePublicCents'>, state: PieceState | undefined): boolean {
  if (filter === 'all') return true;
  if (filter === 'stock') return !!state?.inStock;
  if (filter === 'etiquettes') return !!state?.inStock && labelState(piece) !== 'ok';
  return state?.status === filter;
}

/** Tris de la liste des pièces (`?tri=`). */
export const PIECE_SORTS = [
  ['recentes', 'Plus récentes'],
  ['anciennes', 'Plus anciennes en place'],
  ['ref', 'Référence'],
  ['prix', 'Prix décroissant'],
  ['prix-asc', 'Prix croissant'],
  ['poids', 'Poids décroissant'],
] as const;
export type PieceSort = (typeof PIECE_SORTS)[number][0];

type SortablePiece = { p: Pick<Piece, 'ref' | 'createdAt' | 'pricePublicCents' | 'realWeightMg'>; s?: Pick<PieceState, 'last'> };
/**
 * Trie (copie) les lignes de la liste. `anciennes` : pièces arrivées depuis le plus longtemps à leur emplacement
 * actuel (stock qui dort, dépôt qui traîne) ; à défaut de mouvement, la date de création.
 */
export function sortPieceRows<T extends SortablePiece>(rows: readonly T[], sort: string): T[] {
  const byRef = (a: T, b: T) => a.p.ref.localeCompare(b.p.ref, 'fr', { numeric: true });
  const since = (r: T) => r.s?.last?.at ?? r.p.createdAt;
  const cmp: Record<string, (a: T, b: T) => number> = {
    anciennes: (a, b) => since(a).localeCompare(since(b)) || byRef(a, b),
    ref: byRef,
    prix: (a, b) => b.p.pricePublicCents - a.p.pricePublicCents || byRef(a, b),
    'prix-asc': (a, b) => a.p.pricePublicCents - b.p.pricePublicCents || byRef(a, b),
    poids: (a, b) => (b.p.realWeightMg ?? -1) - (a.p.realWeightMg ?? -1) || byRef(a, b),
  };
  return [...rows].sort(cmp[sort] ?? ((a, b) => b.p.createdAt.localeCompare(a.p.createdAt) || b.p.ref.localeCompare(a.p.ref)));
}

/** Jours entiers écoulés depuis `iso` (0 si dans le futur). */
export function daysSince(iso: string | undefined, now = new Date()): number | undefined {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return undefined;
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

/** Ce qui demande une action sur une pièce, affiché en tête de fiche et en pastilles sur la liste. */
export type PieceTodo = 'missing' | 'label_never' | 'label_price' | 'no_price' | 'no_weight';
export const PIECE_TODO_LABEL: Record<PieceTodo, string> = {
  missing: 'Manquante',
  label_never: 'Étiquette à imprimer',
  label_price: 'Prix changé depuis l’étiquette',
  no_price: 'Prix public à fixer',
  no_weight: 'Poids réel à peser',
};

/**
 * À faire pour une pièce, du plus urgent au moins urgent. Seules les pièces en stock (ou manquantes) sont concernées :
 * une pièce vendue n'a plus rien à faire. `weighable` : métal précieux suivi par l'atelier (le poids réel compte).
 */
export function pieceTodos(
  piece: Pick<Piece, 'labelPrintedAt' | 'labelPriceCents' | 'pricePublicCents' | 'realWeightMg'>,
  state: Pick<PieceState, 'status' | 'inStock'> | undefined,
  opts: { weighable?: boolean } = {},
): PieceTodo[] {
  if (state?.status === 'missing') return ['missing'];
  if (!state?.inStock) return [];
  const out: PieceTodo[] = [];
  if (piece.pricePublicCents <= 0) out.push('no_price');
  const label = labelState(piece);
  if (label === 'never') out.push('label_never');
  else if (label === 'price_changed') out.push('label_price');
  if (opts.weighable && piece.realWeightMg === undefined) out.push('no_weight');
  return out;
}

/** Chiffres d'un modèle pour la liste et la fiche des modèles. */
export interface ModelPieceStats {
  /** Exemplaires en stock (tous emplacements). */
  stock: number;
  /** Valeur du stock au prix public. */
  valueCents: number;
  /** Exemplaires en dépôt ou au salon (hors atelier). */
  away: number;
  /** Exemplaires vendus (ventes effectives, retours déduits). */
  sold: number;
  /** Dernière vente. */
  lastSoldAt?: string;
  /** Pièces en stock dont l'étiquette est à imprimer. */
  toLabel: number;
  /** Pièces manquantes. */
  missing: number;
}

/**
 * Chiffres par modèle en une passe (docs/13_ERGONOMIE.md §4) : stock, valeur, ventes, étiquettes à imprimer.
 * `movements` : journal sans les supprimés ; les couples annulés (contre-mouvements) sont écartés ici.
 */
export function modelPieceStats(pieces: readonly Piece[], states: ReadonlyMap<string, PieceState>, movements: readonly Movement[]): Map<string, ModelPieceStats> {
  const out = new Map<string, ModelPieceStats>();
  const modelOf = new Map<string, string>();
  const get = (id: string) => out.get(id) ?? out.set(id, { stock: 0, valueCents: 0, away: 0, sold: 0, toLabel: 0, missing: 0 }).get(id)!;
  for (const p of pieces) {
    if (p.deletedAt || !p.modelId) continue;
    modelOf.set(p.id, p.modelId);
    const st = get(p.modelId);
    const s = states.get(p.id);
    if (s?.status === 'missing') st.missing++;
    if (!s?.inStock) continue;
    st.stock += s.qty;
    st.valueCents += s.qty * p.pricePublicCents;
    if (s.status === 'consigned' || s.status === 'fair' || s.status === 'client') st.away += s.qty;
    if (labelState(p) !== 'ok') st.toLabel++;
  }
  for (const m of activeMovements(movements.filter((m) => m.pieceId && modelOf.has(m.pieceId)))) {
    const st = get(modelOf.get(m.pieceId!)!);
    if (m.nature === 'sale' && m.toLocationId === OUTSIDE) {
      st.sold += m.qty;
      if (!st.lastSoldAt || m.at > st.lastSoldAt) st.lastSoldAt = m.at;
    } else if (m.nature === 'return' && m.fromLocationId === OUTSIDE) st.sold -= m.qty;
  }
  for (const st of out.values()) st.sold = Math.max(0, st.sold);
  return out;
}

// ---------------------------------------------------------------- actions

/** Réserve une pièce (pour une cliente ou avec une note). N'écrit aucun mouvement : la pièce reste à son emplacement. */
export async function reservePiece(store: LocalStore, pieceId: string, opts: { clientId?: string; note?: string } = {}) {
  return store.update('pieces', pieceId, { reservedAt: new Date().toISOString(), reservedFor: opts.clientId || undefined, reservedNote: opts.note?.trim() || undefined });
}

/** Lève la réservation. */
export async function unreservePiece(store: LocalStore, pieceId: string) {
  return store.update('pieces', pieceId, { reservedAt: undefined, reservedFor: undefined, reservedNote: undefined });
}

/** Champs descriptifs modifiables d'une pièce (jamais son emplacement ni son statut : ceux-là viennent du journal). */
export type PiecePatch = Partial<Pick<Piece, 'label' | 'realWeightMg' | 'fineness' | 'hallmarked' | 'photoBlobIds' | 'pricePublicCents' | 'priceProCents' | 'recycled'>>;
export async function updatePiece(store: LocalStore, pieceId: string, patch: PiecePatch) {
  return store.update('pieces', pieceId, patch);
}

/**
 * Inventaire : enregistre les pièces attendues à `locationId` mais non retrouvées en `adjustment` vers « hors stock »
 * (docType 'inventory' → statut « manquante »). Une pièce de série sort pour le nombre d'exemplaires restant à cet emplacement.
 * Correction ultérieure (pièce retrouvée) : contre-mouvement, voir `markPieceFound`.
 */
export async function recordMissingPieces(store: LocalStore, input: { locationId: string; pieceIds: string[]; note?: string }): Promise<{ inventoryId: string; count: number }> {
  const inventoryId = crypto.randomUUID();
  const movements = journal(store);
  const dateLabel = new Date().toLocaleDateString('fr-FR');
  let count = 0;
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    const list = input.pieceIds.flatMap((id) => {
      const piece = store.get('pieces', id);
      if (!piece) return [];
      const qty = pieceQty(movements, id, input.locationId);
      if (qty <= 0) return [];
      count++;
      return [{
        nature: 'adjustment' as const,
        pieceId: id,
        qty,
        weightMg: piece.realWeightMg !== undefined ? piece.realWeightMg * qty : undefined,
        ...movementMetal(piece.metal, piece.fineness),
        fromLocationId: input.locationId,
        toLocationId: OUTSIDE,
        docType: 'inventory' as const,
        docId: inventoryId,
        note: `Manquante à l’inventaire du ${dateLabel}${input.note?.trim() ? ` — ${input.note.trim()}` : ''}`,
      }];
    });
    writeMovements(b, list);
  });
  return { inventoryId, count };
}

/**
 * Pièce manquante retrouvée (`pieceFoundMovements`) : contre-mouvement de la sortie « manquante »,
 * puis transfert vers `locationId` si elle est retrouvée ailleurs que là d'où elle était sortie.
 * Elle retrouve son statut d'avant ; la réservation éventuelle n'est pas touchée.
 * Si la sortie figurait au livre de police (retour de salon ou de dépôt), une contre-écriture y est ajoutée.
 */
export async function markPieceFound(store: LocalStore, pieceId: string, input: { locationId: string; reason?: string }): Promise<Movement[]> {
  let written: Movement[] = [];
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    const list = pieceFoundMovements(journal(store), pieceId, { at: new Date().toISOString(), toLocationId: input.locationId, reason: input.reason, newId: () => b.newId() });
    for (const m of list) {
      const errors = validateMovement(m);
      if (errors.length) throw new Error(errors.join(' '));
      b.insert('movements', m as never);
    }
    const back = list[0]!;
    const registry = registryEntries(store);
    const done = reversedIds(registry);
    const series = deviceLetter(store);
    const chain: RegistryEntry[] = registry.filter((e) => e.series === series);
    for (const e of registry) {
      if (e.movementId !== back.reverses || e.reverses || done.has(e.id)) continue;
      const entry = appendEntry(chain, { ...reversalDraft(e, back.at, back.note), movementId: back.id }, { id: b.newId(), series });
      chain.push(entry);
      b.insert('registry', entry as never);
    }
    written = list;
  });
  return written;
}
