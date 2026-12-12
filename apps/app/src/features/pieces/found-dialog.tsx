'use client';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { missingMovement } from '@orfesync/stock';
import type { Piece } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { markPieceFound } from '@/lib/domain/pieces';
import { useLocationNames } from '@/features/pieces/piece-status';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { fmtDate } from '@/lib/utils';

const REASONS = ['Rangée au mauvais endroit', 'Oubliée dans une boîte de salon', 'Rendue par le dépôt', 'Non scannée à l’inventaire'];

/**
 * « Retrouvée » : une pièce manquante réapparaît. Contre-mouvement de la sortie « manquante »
 * (journal immuable), puis transfert vers l'emplacement choisi s'il diffère.
 */
export function FoundDialog({ piece, open, onOpenChange, defaultLocationId = 'workshop', onDone }: {
  piece: Pick<Piece, 'id' | 'ref' | 'label'>;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultLocationId?: string;
  onDone?: (locationId: string) => void;
}) {
  const movements = useTable('movements');
  const locations = useTable('locations');
  const names = useLocationNames();
  const [locationId, setLocationId] = useState(defaultLocationId);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setLocationId(defaultLocationId); setReason(''); } }, [open, defaultLocationId]);

  const missing = useMemo(() => missingMovement(movements.filter((m) => !m.deletedAt), piece.id), [movements, piece.id]);
  const options = locations.filter((l) => !l.deletedAt && l.active && l.id !== 'outside');

  const save = async () => {
    setBusy(true);
    try {
      await markPieceFound(db(), piece.id, { locationId, reason });
      toast.success(`${piece.ref} retrouvée : ${names.get(locationId) ?? 'Atelier'}`);
      onOpenChange(false);
      onDone?.(locationId);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Enregistrement impossible');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={`Retrouvée — ${piece.ref}`}
        description={missing ? `Sortie « manquante » le ${fmtDate(missing.at.slice(0, 10))} (${names.get(missing.fromLocationId) ?? missing.fromLocationId}). Elle est annulée par un contre-mouvement : la pièce retrouve son statut d’avant.` : 'Cette pièce n’est pas enregistrée comme manquante.'}
      >
        <div className="space-y-4">
          <Field label="Retrouvée à">
            <NativeSelect value={locationId} onChange={(e) => setLocationId(e.target.value)}>
              {!options.some((l) => l.id === 'workshop') && <option value="workshop">Atelier</option>}
              {options.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Raison" hint="Reprise dans l’historique de la pièce">
            <Input list="ofs-found-reasons" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Rangée au mauvais endroit" />
            <datalist id="ofs-found-reasons">{REASONS.map((r) => <option key={r} value={r} />)}</datalist>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={!missing || busy} onClick={save}>Enregistrer « Retrouvée »</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
