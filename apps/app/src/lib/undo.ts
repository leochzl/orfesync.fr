import { toast } from 'sonner';
import type { TableName } from '@orfesync/db-local';
import { db } from '@/lib/data';

/**
 * Suppression logique + toast « Annuler » (docs/13_ERGONOMIE.md §1) : efface le tombstone, l'élément revient tel quel.
 * Pas pour le journal des mouvements ni le livre de police (immuables : contre-mouvement / contre-écriture).
 */
export async function removeWithUndo(table: TableName, id: string, message: string) {
  await db().remove(table, id);
  toast(message, { duration: 8000, action: { label: 'Annuler', onClick: () => void db().update(table, id, { deletedAt: undefined } as never) } });
}
