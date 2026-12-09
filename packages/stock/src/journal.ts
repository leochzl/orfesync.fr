import type { Movement } from './types';

/** Compare deux horodatages ISO (chronologique ; repli sur l'ordre lexical si illisibles). */
export function compareAt(a: string, b: string): number {
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return a < b ? -1 : a > b ? 1 : 0;
  return ta - tb;
}

/** Tri chronologique stable (à date égale, l'ordre d'apparition est conservé). */
export function sortMovements(movements: readonly Movement[]): Movement[] {
  return movements
    .map((m, i) => ({ m, i }))
    .sort((x, y) => compareAt(x.m.at, y.m.at) || x.i - y.i)
    .map((x) => x.m);
}

/**
 * Contre-mouvement : annule `m` en inversant départ et arrivée (même nature, quantité, poids, prix).
 * Un contre-mouvement ne s'annule pas lui-même : on saisit à nouveau le bon mouvement.
 */
export function reverseMovement(m: Movement, opts: { id: string; at: string; note?: string }): Movement {
  if (m.reverses) {
    throw new Error('Un contre-mouvement ne peut pas être annulé : saisir à nouveau le bon mouvement.');
  }
  return {
    ...m,
    id: opts.id,
    at: opts.at,
    fromLocationId: m.toLocationId,
    toLocationId: m.fromLocationId,
    reverses: m.id,
    note: opts.note ?? `Annulation de ${m.id}`,
  };
}

/** Vrai si un contre-mouvement du journal annule le mouvement `id`. */
export function isReversed(movements: readonly Movement[], id: string): boolean {
  return movements.some((m) => m.reverses === id);
}

/**
 * Mouvements à afficher : sans les mouvements annulés ni leurs contre-mouvements.
 * Un contre-mouvement dont l'original n'est pas dans la liste (liste filtrée par période) est conservé.
 */
export function activeMovements(movements: readonly Movement[]): Movement[] {
  const ids = new Set(movements.map((m) => m.id));
  const reversed = new Set<string>();
  for (const m of movements) if (m.reverses && ids.has(m.reverses)) reversed.add(m.reverses);
  return movements.filter((m) => !reversed.has(m.id) && !(m.reverses && reversed.has(m.reverses)));
}

export interface MovementFilter {
  materialId?: string;
  pieceId?: string;
  /** Mouvements qui partent de cet emplacement ou y arrivent. */
  locationId?: string;
  /** Borne basse incluse (date `AAAA-MM-JJ` ou horodatage ISO). */
  from?: string;
  /** Borne haute incluse (une date `AAAA-MM-JJ` couvre toute la journée). */
  to?: string;
}

/** Mouvements correspondant au filtre, triés chronologiquement. */
export function movementsFor(movements: readonly Movement[], filter: MovementFilter): Movement[] {
  const { materialId, pieceId, locationId, from, to } = filter;
  return sortMovements(
    movements.filter(
      (m) =>
        (materialId === undefined || m.materialId === materialId) &&
        (pieceId === undefined || m.pieceId === pieceId) &&
        (locationId === undefined || m.fromLocationId === locationId || m.toLocationId === locationId) &&
        (from === undefined || m.at.slice(0, from.length) >= from) &&
        (to === undefined || m.at.slice(0, to.length) <= to),
    ),
  );
}
