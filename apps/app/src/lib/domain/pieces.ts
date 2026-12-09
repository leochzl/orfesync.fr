import { isPrecious, type Fineness, type Metal } from '@orfesync/metals';
import { OUTSIDE, pieceLocation, pieceQty, pieceStatus, type Location, type Movement, type PieceStatus } from '@orfesync/stock';
import type { LocalStore, Piece } from '@orfesync/db-local';
import { ensureBaseLocations, journal, writeMovements } from './journal';
import { nextPieceRef } from './numbering';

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
}

/** État d'une pièce calculé à partir du journal (jamais saisi). */
export function pieceState(movements: readonly Movement[], piece: Pick<Piece, 'id' | 'reservedAt'>, locations: readonly Location[]): PieceState {
  const base = pieceStatus(movements, piece.id, locations);
  const locationId = pieceLocation(movements, piece.id);
  const qty = pieceQty(movements, piece.id);
  const inStock = locationId !== undefined && locationId !== OUTSIDE && qty > 0;
  const status: PieceDisplayStatus = base === 'workshop' && piece.reservedAt ? 'reserved' : base;
  return { status, locationId, qty, inStock };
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
 * Correction ultérieure (pièce retrouvée) : contre-mouvement.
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
