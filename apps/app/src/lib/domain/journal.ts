import { OUTSIDE, WORKSHOP, validateMovement, type Movement } from '@orfesync/stock';
import type { BatchWriter, LocalStore, MovementRecord } from '@orfesync/db-local';

export type NewMovement = Omit<Movement, 'id' | 'at'> & { at?: string };

/** Emplacements de base : l'atelier (id fixe) et « hors stock ». */
export function ensureBaseLocations(b: BatchWriter, store: LocalStore) {
  if (!store.get('locations', WORKSHOP)) b.insert('locations', { id: WORKSHOP, kind: 'workshop', name: 'Atelier', active: true });
  if (!store.get('locations', OUTSIDE)) b.insert('locations', { id: OUTSIDE, kind: 'outside', name: 'Hors stock', active: true });
}

/**
 * Écrit des mouvements au journal dans un lot atomique, après contrôle (`validateMovement`).
 * Le journal est immuable : une correction passe par `reverseMovement` (contre-mouvement), jamais par une modification.
 */
export function writeMovements(b: BatchWriter, list: NewMovement[], at = new Date().toISOString()): MovementRecord[] {
  return list.map((m) => {
    const id = b.newId();
    const full = { ...m, id, at: m.at ?? at } as Movement;
    const errors = validateMovement(full);
    if (errors.length) throw new Error(errors.join(' '));
    return b.insert('movements', full as Parameters<BatchWriter['insert']>[1] as never) as MovementRecord;
  });
}

/** Mouvements actifs (non supprimés) du journal. */
export const journal = (store: LocalStore): MovementRecord[] => store.all('movements').filter((m) => !m.deletedAt);
