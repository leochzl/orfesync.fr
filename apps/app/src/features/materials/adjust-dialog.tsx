'use client';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { OUTSIDE, WORKSHOP, materialStock } from '@orfesync/stock';
import type { Material } from '@orfesync/db-local';
import { useTable } from '@/lib/hooks';
import { adjustMaterialStock } from '@/lib/domain/materials';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { WeightInput } from '@/components/metal';
import { cn } from '@/lib/utils';
import { formatQty } from './labels';

/** Inventaire : on saisit ce qu'on a pesé ou compté, l'app écrit l'écart comme un ajustement motivé. */
export function AdjustDialog({ open, onOpenChange, material }: { open: boolean; onOpenChange: (o: boolean) => void; material: Material }) {
  const movements = useTable('movements');
  const locations = useTable('locations');
  const places = useMemo(() => {
    const list = locations.filter((l) => l.id !== OUTSIDE && l.active);
    if (!list.some((l) => l.id === WORKSHOP)) list.unshift({ id: WORKSHOP, name: 'Atelier', kind: 'workshop', active: true } as (typeof list)[number]);
    return list;
  }, [locations]);
  const [locationId, setLocationId] = useState(WORKSHOP);
  const [counted, setCounted] = useState<number | undefined>();
  const [reason, setReason] = useState('');
  useEffect(() => { if (open) { setCounted(undefined); setReason(''); setLocationId(WORKSHOP); } }, [open]);

  const current = useMemo(() => materialStock(movements, material.id, { locationId }).qty, [movements, material.id, locationId]);
  const diff = counted === undefined ? 0 : counted - current;
  const isMg = material.unit === 'mg';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Inventaire / ajustement" description={material.name}>
        <div className="space-y-4">
          {places.length > 1 && (
            <Field label="Emplacement">
              <NativeSelect value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                {places.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </NativeSelect>
            </Field>
          )}
          <div className="flex items-center justify-between border bg-muted/40 px-3 py-2 text-[13.5px]">
            <span className="text-muted-foreground">Stock calculé</span>
            <span className="font-mono tabular-nums">{formatQty(material.unit, current)}</span>
          </div>
          <Field label={isMg ? 'Poids constaté à la pesée' : 'Quantité comptée'}>
            {isMg
              ? <WeightInput valueMg={counted} onChangeMg={setCounted} autoFocus />
              : <Input inputMode="numeric" autoFocus value={counted ?? ''} onChange={(e) => setCounted(e.target.value === '' ? undefined : Math.max(0, Math.round(Number(e.target.value)) || 0))} />}
          </Field>
          {counted !== undefined && (
            <p className={cn('text-[13.5px]', diff === 0 ? 'text-muted-foreground' : diff < 0 ? 'text-danger' : 'text-success')}>
              {diff === 0 ? 'Aucun écart : rien ne sera écrit.' : `Écart : ${diff > 0 ? '+' : '−'}${formatQty(material.unit, Math.abs(diff))} (mouvement d’ajustement)`}
            </p>
          )}
          <Field label="Motif" hint="Obligatoire : pesée d’inventaire, chute perdue, erreur de saisie…">
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
        <DialogFooter className="mt-5">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={counted === undefined || diff === 0 || !reason.trim()} onClick={async () => {
            try {
              await adjustMaterialStock({ materialId: material.id, locationId, countedQty: counted!, reason });
              toast.success('Ajustement écrit au journal.');
              onOpenChange(false);
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}>Enregistrer l’écart</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
