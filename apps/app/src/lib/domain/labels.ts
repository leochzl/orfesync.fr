import type { LocalStore, Piece } from '@orfesync/db-local';
import type { PieceState } from './pieces';

/**
 * État de l'étiquette d'une pièce : jamais imprimée, prix changé depuis l'impression, ou à jour.
 * Le prix n'est comparé que s'il figurait sur l'étiquette (`labelPriceCents`).
 */
export type LabelState = 'never' | 'price_changed' | 'ok';

export function labelState(p: Pick<Piece, 'labelPrintedAt' | 'labelPriceCents' | 'pricePublicCents'>): LabelState {
  if (!p.labelPrintedAt) return 'never';
  if (p.labelPriceCents !== undefined && p.labelPriceCents !== p.pricePublicCents) return 'price_changed';
  return 'ok';
}

/** Pièce à étiqueter : encore en stock (ni vendue ni manquante) et étiquette jamais imprimée ou prix changé. */
export function needsLabel(p: Pick<Piece, 'deletedAt' | 'labelPrintedAt' | 'labelPriceCents' | 'pricePublicCents'>, state: PieceState | undefined): boolean {
  return !p.deletedAt && !!state?.inStock && labelState(p) !== 'ok';
}

/** Étiquettes proposées pour une pièce : une, ou une par exemplaire en stock pour une série. */
export function defaultLabelQty(p: Pick<Piece, 'seriesQty'>, state: PieceState | undefined): number {
  return p.seriesQty ? Math.max(1, state?.qty ?? 0) : 1;
}

/**
 * Répartit les étiquettes en planches de `perSheet` cases, en sautant les `skip` premières cases
 * de la première planche (planche déjà entamée). Case vide : `null`.
 */
export function layoutSheets<T>(labels: readonly T[], skip: number, perSheet: number): (T | null)[][] {
  const start = Math.min(Math.max(0, Math.floor(skip)), perSheet - 1);
  const cells: (T | null)[] = [...Array.from({ length: start }, () => null), ...labels];
  const out: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += perSheet) out.push(cells.slice(i, i + perSheet));
  return out;
}

/** Case de départ de la prochaine planche entamée, après `used` cases occupées (0 si la planche est pleine). */
export const nextStartCell = (skip: number, count: number, perSheet: number) => (skip + count) % perSheet;

/**
 * Marque les étiquettes comme imprimées, après confirmation (« Les étiquettes sont-elles bien sorties ? »).
 * `withPrice` : le prix public figurait sur l'étiquette (sert à signaler un prix changé depuis).
 */
export async function markLabelsPrinted(store: LocalStore, pieceIds: readonly string[], opts: { withPrice: boolean; at?: string }): Promise<number> {
  const at = opts.at ?? new Date().toISOString();
  let n = 0;
  await store.batch((b) => {
    for (const id of new Set(pieceIds)) {
      const p = store.get('pieces', id);
      if (!p || p.deletedAt) continue;
      b.update('pieces', id, { labelPrintedAt: at, labelPriceCents: opts.withPrice ? p.pricePublicCents : undefined });
      n++;
    }
  });
  return n;
}

/** Pièces créées par un import (catalogue avec stock, ou liste de pièces), pour en imprimer les étiquettes. */
export function importedPieceIds(store: LocalStore, importBatchId: string): string[] {
  const batch = store.get('importBatches', importBatchId);
  if (!batch || batch.undoneAt) return [];
  return batch.created.filter((c) => c.table === 'pieces').map((c) => c.id);
}
