'use client';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { Piece } from '@orfesync/db-local';
import type { MovementNature } from '@orfesync/stock';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { reservePiece } from '@/lib/domain/pieces';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/input';

/** Libellés des natures de mouvement, côté pièce. */
export const NATURE_LABEL: Record<MovementNature, string> = {
  purchase: 'Achat',
  purchase_individual: 'Achat à un particulier',
  client_material_in: 'Matière cliente reçue',
  client_material_out: 'Matière cliente rendue',
  melt_in: 'Entrée en fonte',
  melt_out: 'Sortie de fonte',
  melt_loss: 'Perte au feu',
  consumption: 'Consommation (lot)',
  production: 'Fabrication',
  transfer: 'Transfert',
  sale: 'Vente',
  return: 'Retour',
  assay_out: 'Envoi à la garantie',
  assay_in: 'Retour de la garantie',
  adjustment: 'Ajustement d’inventaire',
};

/** Réserver une pièce : pour une cliente (facultatif) et/ou avec une note. */
export function ReserveDialog({ piece, open, onOpenChange }: { piece: Piece; open: boolean; onOpenChange: (o: boolean) => void }) {
  const clients = useTable('clients');
  const [clientId, setClientId] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open) { setClientId(piece.reservedFor ?? ''); setNote(piece.reservedNote ?? ''); }
  }, [open, piece.reservedFor, piece.reservedNote]);
  const options = useMemo(() => clients.filter((c) => !c.deletedAt).sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((c) => ({ value: c.id, label: [c.firstName, c.name].filter(Boolean).join(' '), hint: c.email })), [clients]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Réserver ${piece.ref}`} description="La pièce reste à son emplacement ; elle apparaît « réservée » jusqu’à la vente ou la levée de la réservation.">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          await reservePiece(db(), piece.id, { clientId, note });
          toast.success('Pièce réservée');
          onOpenChange(false);
        }}>
          <Field label="Pour" hint="Facultatif">
            <Select value={clientId} onValueChange={setClientId} options={options} placeholder="Choisir une cliente" clearable emptyText="Aucune cliente enregistrée" />
          </Field>
          <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Passe la chercher samedi" /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit">Réserver</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
