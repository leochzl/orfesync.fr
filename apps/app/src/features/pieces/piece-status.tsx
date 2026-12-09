'use client';
import { useMemo } from 'react';
import { useTable } from '@/lib/hooks';
import { PIECE_STATUS_LABEL, PIECE_STATUS_TONE, pieceStates, type PieceDisplayStatus, type PieceState } from '@/lib/domain/pieces';
import { StatusPill } from '@/components/metal';

/** Statut d'une pièce (À l'atelier, En dépôt, Vendue…). */
export function PieceStatusPill({ status, className }: { status: PieceDisplayStatus; className?: string }) {
  return <StatusPill tone={PIECE_STATUS_TONE[status]} className={className}>{PIECE_STATUS_LABEL[status]}</StatusPill>;
}

/** États (statut, emplacement, exemplaires) de toutes les pièces, recalculés à chaque mouvement. */
export function usePieceStates(): Map<string, PieceState> {
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const locations = useTable('locations');
  return useMemo(() => pieceStates(movements.filter((m) => !m.deletedAt), pieces, locations), [pieces, movements, locations]);
}

/** Noms des emplacements (atelier, boutiques, salons…). */
export function useLocationNames(): Map<string, string> {
  const locations = useTable('locations');
  return useMemo(() => {
    const m = new Map(locations.map((l) => [l.id, l.name]));
    if (!m.has('workshop')) m.set('workshop', 'Atelier');
    if (!m.has('outside')) m.set('outside', 'Hors stock');
    return m;
  }, [locations]);
}

