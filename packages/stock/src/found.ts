import { activeMovements, reverseMovement, sortMovements } from './journal';
import { isMissingAdjustment } from './pieces';
import { OUTSIDE, type Movement } from './types';

/**
 * Sortie « manquante » en vigueur d'une pièce : son dernier mouvement effectif s'il s'agit d'un ajustement
 * « manquant » (voir isMissingAdjustment). `undefined` si la pièce n'est pas manquante.
 */
export function missingMovement(movements: readonly Movement[], pieceId: string): Movement | undefined {
  const last = sortMovements(activeMovements(movements.filter((m) => m.pieceId === pieceId))).at(-1);
  return last && isMissingAdjustment(last) ? last : undefined;
}

export interface PieceFoundInput {
  /** Horodatage ISO du constat. */
  at: string;
  /** Emplacement où la pièce est retrouvée (l'atelier, en général). */
  toLocationId: string;
  /** Raison ou circonstance (« Retrouvée dans le tiroir »…), reprise dans la note. */
  reason?: string;
  /** Fabrique d'identifiants pour les mouvements créés. */
  newId: () => string;
}

/** Ajoute `ms` millisecondes à un horodatage ISO (repli : horodatage inchangé). */
function later(at: string, ms: number): string {
  const t = Date.parse(at);
  return Number.isNaN(t) ? at : new Date(t + ms).toISOString();
}

/**
 * Pièce manquante retrouvée : contre-mouvement de la sortie « manquante » (la pièce revient à l'emplacement
 * d'où elle était sortie et retrouve son statut d'avant), suivi d'un transfert vers `toLocationId`
 * si elle est retrouvée ailleurs. Le journal reste immuable : rien n'est modifié ni supprimé.
 * Lève une erreur si la pièce n'est pas manquante ou si l'emplacement est « hors stock ».
 */
export function pieceFoundMovements(
  movements: readonly Movement[],
  pieceId: string,
  input: PieceFoundInput,
): Movement[] {
  const missing = missingMovement(movements, pieceId);
  if (!missing) throw new Error('Cette pièce n’est pas enregistrée comme manquante.');
  if (!input.toLocationId || input.toLocationId === OUTSIDE) {
    throw new Error('Choisir l’emplacement où la pièce a été retrouvée.');
  }
  const reason = input.reason?.trim();
  const note = `Retrouvée${reason ? ` — ${reason}` : ''}`;
  const back = reverseMovement(missing, { id: input.newId(), at: input.at, note });
  if (back.toLocationId === input.toLocationId) return [back];
  const { reverses: _r, payment: _p, totalPriceCents: _t, counterpartyId: _c, ...rest } = back;
  const transfer: Movement = {
    ...rest,
    id: input.newId(),
    at: later(input.at, 1),
    nature: 'transfer',
    fromLocationId: back.toLocationId,
    toLocationId: input.toLocationId,
    note,
  };
  return [back, transfer];
}
