/**
 * Certificats d'authenticité (docs/6_REGISTRES_LEGAUX.md §5) : numérotés, figés à l'émission.
 * Photo, désignation, métal, titre, poids, poinçons, origine recyclée (traçable par le journal), date, QR vers la vitrine.
 * Jamais de valeur d'assurance.
 */
import type { Certificate, LocalStore, NewRecord, Piece } from '@orfesync/db-local';
import { nextDocNumber } from '@/lib/domain/numbering';
import { isoDay, workshopOrDefault } from '@/lib/domain/invoices';
import { workshopName } from '@/lib/domain/workshop';

/** Adresse publique de la vitrine (si l'atelier a un slug). */
export const showcaseUrl = (slug?: string) => (slug ? `https://orfesync.fr/a/${encodeURIComponent(slug)}` : undefined);

/**
 * Origine recyclée : la pièce est marquée « recyclée », ou son lot de fabrication a consommé une matière
 * issue d'une fonte (lingot obtenu en refondant de vieux bijoux).
 */
export function tracedRecycled(store: LocalStore, piece: Piece): boolean {
  if (piece.recycled) return true;
  const batch = piece.batchId ? store.get('productionBatches', piece.batchId) : undefined;
  if (!batch) return false;
  const meltOutputs = new Set(store.all('meltBatches').filter((m) => m.status === 'done' && m.output).map((m) => m.output!.materialId));
  return batch.materialsUsed.some((u) => meltOutputs.has(u.materialId));
}

export function hallmarksText(store: LocalStore, piece: Piece): string | undefined {
  const w = workshopOrDefault(store);
  const master = [w.hallmark?.symbol, w.hallmark?.letters].filter(Boolean).join(' ');
  const parts = [master ? `Poinçon de maître ${master}` : '', piece.hallmarked ? 'poinçon de garantie' : ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

export async function issueCertificate(store: LocalStore, pieceId: string, opts: { recycled: boolean; hallmarks?: string; label?: string }): Promise<Certificate> {
  const piece = store.get('pieces', pieceId);
  if (!piece) throw new Error('Pièce introuvable.');
  const w = workshopOrDefault(store);
  const url = showcaseUrl(w.slug);
  return store.insert('certificates', {
    number: nextDocNumber(store, 'CER'),
    pieceId,
    issuedAt: isoDay(),
    content: {
      label: (opts.label ?? piece.label).trim() || piece.label,
      ref: piece.ref,
      recycled: opts.recycled,
      ...(piece.metal ? { metal: piece.metal } : {}),
      ...(piece.fineness ? { fineness: piece.fineness } : {}),
      ...(piece.realWeightMg ? { weightMg: piece.realWeightMg } : {}),
      ...(opts.hallmarks?.trim() ? { hallmarks: opts.hallmarks.trim() } : {}),
      ...(piece.photoBlobIds[0] ? { photoBlobId: piece.photoBlobIds[0] } : {}),
      maker: workshopName(w),
      ...(url ? { showcaseUrl: url } : {}),
    },
  } as NewRecord<Certificate>);
}
