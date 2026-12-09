import { activeMovements, sortMovements } from './journal';
import {
  OUTSIDE,
  WORKSHOP,
  type Location,
  type LocationKind,
  type Movement,
  type PieceStatus,
} from './types';

/** Préfixes de note qui qualifient une sortie d'inventaire de « manquante » (insensible à la casse). */
export const MISSING_NOTE_PREFIXES = ['missing', 'manquant', 'perdu', 'vol'] as const;

/**
 * Règle « pièce manquante » : un mouvement `adjustment` vers `OUTSIDE` qui vient d'un inventaire
 * (`docType: 'inventory'`) ou dont la note commence par « missing », « manquant(e) », « perdu(e) » ou « vol ».
 * Les autres ajustements vers OUTSIDE (casse, destruction…) donnent le statut 'unknown'.
 */
export function isMissingAdjustment(m: Movement): boolean {
  if (m.nature !== 'adjustment' || m.toLocationId !== OUTSIDE) return false;
  if (m.docType === 'inventory') return true;
  const note = (m.note ?? '').trim().toLowerCase();
  return MISSING_NOTE_PREFIXES.some((p) => note.startsWith(p));
}

const STATUS_BY_KIND: Readonly<Record<LocationKind, PieceStatus>> = {
  workshop: 'workshop',
  shop: 'consigned',
  fair: 'fair',
  client: 'client',
  assay_office: 'assay',
  foundry: 'unknown',
  outside: 'unknown',
};

/** Dernier mouvement effectif (hors couples annulés) d'une pièce. */
function lastMovement(movements: readonly Movement[], pieceId: string): Movement | undefined {
  const own = activeMovements(movements.filter((m) => m.pieceId === pieceId));
  return sortMovements(own).at(-1);
}

/**
 * Emplacement actuel d'une pièce : arrivée de son dernier mouvement effectif
 * (tri par `at`, puis ordre d'apparition). `undefined` si aucun mouvement.
 */
export function pieceLocation(movements: readonly Movement[], pieceId: string): string | undefined {
  return lastMovement(movements, pieceId)?.toLocationId;
}

/**
 * Statut d'une pièce, déduit de son dernier mouvement effectif :
 * vers OUTSIDE par `sale` → 'sold' ; ajustement « manquant » (voir isMissingAdjustment) → 'missing' ;
 * autre sortie → 'unknown'. Sinon selon le type d'emplacement : shop → 'consigned', fair → 'fair',
 * client → 'client', assay_office → 'assay', workshop → 'workshop' (fonderie, inconnu → 'unknown').
 * L'id `WORKSHOP` vaut atelier même s'il manque dans `locations`.
 */
export function pieceStatus(
  movements: readonly Movement[],
  pieceId: string,
  locations: readonly Location[],
): PieceStatus {
  const last = lastMovement(movements, pieceId);
  if (!last) return 'unknown';
  const to = last.toLocationId;
  if (to === OUTSIDE) {
    if (last.nature === 'sale') return 'sold';
    return isMissingAdjustment(last) ? 'missing' : 'unknown';
  }
  const loc = locations.find((l) => l.id === to);
  if (loc) return STATUS_BY_KIND[loc.kind];
  return to === WORKSHOP ? 'workshop' : 'unknown';
}

/**
 * Nombre d'exemplaires d'une pièce (séries non suivies à l'unité) : à un emplacement donné,
 * ou au total hors OUTSIDE.
 */
export function pieceQty(movements: readonly Movement[], pieceId: string, locationId?: string): number {
  const counts = (loc: string) => loc !== OUTSIDE && (locationId === undefined || loc === locationId);
  let qty = 0;
  for (const m of movements) {
    if (m.pieceId !== pieceId) continue;
    if (counts(m.fromLocationId)) qty -= m.qty;
    if (counts(m.toLocationId)) qty += m.qty;
  }
  return qty;
}
