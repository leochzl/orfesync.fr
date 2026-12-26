'use client';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { categoriesOf, fileModels } from '@/lib/domain/catalog-groups';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, NativeSelect } from '@/components/ui/input';
import { CategoryOptions, CollectionInput } from './group-fields';

/** Range les modèles cochés dans une catégorie et / ou une collection. */
export function FileModelsDialog({ open, onOpenChange, ids, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; ids: string[]; onDone: () => void }) {
  const groups = useTable('catalogGroups');
  const models = useTable('models');
  const categories = useMemo(() => categoriesOf(groups, models), [groups, models]);
  const [category, setCategory] = useState('');
  const [collection, setCollection] = useState('');
  const [none, setNone] = useState(false);
  useEffect(() => { if (open) { setCategory(''); setCollection(''); setNone(false); } }, [open]);
  const nothing = !category && !collection.trim() && !none;
  const submit = async () => {
    try {
      const undo = await fileModels(db(), ids, { ...(category ? { category } : {}), ...(none ? { collection: '' } : collection.trim() ? { collection } : {}) });
      toast(`${ids.length} modèle${ids.length > 1 ? 's rangés' : ' rangé'}.`, { duration: 8000, action: { label: 'Annuler', onClick: () => void undo() } });
      onOpenChange(false);
      onDone();
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Ranger ${ids.length} modèle${ids.length > 1 ? 's' : ''}`} description="Un champ laissé vide ne change rien.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!nothing) void submit(); }}>
          <Field label="Catégorie">
            <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Ne pas changer</option>
              {CategoryOptions({ categories })}
            </NativeSelect>
          </Field>
          {!none && <Field label="Collection" hint="Choisissez-en une ou tapez un nouveau nom."><CollectionInput value={collection} onChange={setCollection} placeholder="Ne pas changer" /></Field>}
          <Checkbox checked={none} onChange={(e) => setNone(e.target.checked)} label="Retirer de leur collection" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={nothing}>Ranger</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
