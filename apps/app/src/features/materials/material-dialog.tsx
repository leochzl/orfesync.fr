'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { isPrecious } from '@orfesync/metals';
import type { Material } from '@orfesync/db-local';
import { createMaterial, defaultMaterialName, updateMaterial, type MaterialInput } from '@/lib/domain/materials';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Field, Input, NativeSelect } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FinenessSelect, MetalSelect, MoneyInput, WeightInput } from '@/components/metal';
import { FORM_LABEL, KIND_LABEL, UNIT_LABEL } from './labels';

const EMPTY: MaterialInput = { kind: 'metal', name: '', metal: 'ag', fineness: 925, form: 'wire', unit: 'mg' };

/** Création ou modification d'une fiche matière (le stock, lui, ne se saisit pas : stock de départ = ajustement). */
export function MaterialDialog({ open, onOpenChange, material, defaults, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; material?: Material; defaults?: Partial<MaterialInput>; onSaved?: (id: string) => void }) {
  const [m, setM] = useState<MaterialInput>(EMPTY);
  const [nameTouched, setNameTouched] = useState(false);
  const [initialQty, setInitialQty] = useState<number | undefined>();
  useEffect(() => {
    if (!open) return;
    const base = material ? { ...material } : { ...EMPTY, ...defaults };
    setM(base as MaterialInput);
    setNameTouched(!!material || !!defaults?.name);
    setInitialQty(undefined);
  }, [open, material, defaults]);

  const set = (patch: Partial<MaterialInput>) => setM((cur) => {
    const next = { ...cur, ...patch };
    if (!nameTouched && next.kind === 'metal' && next.metal) next.name = defaultMaterialName(next.metal, next.fineness, next.form);
    return next;
  });
  const isMetal = m.kind === 'metal';

  const submit = async () => {
    try {
      if (material) {
        await updateMaterial(material.id, m);
        toast.success('Matière modifiée.');
        onSaved?.(material.id);
      } else {
        const clean: MaterialInput = isMetal ? { ...m, unit: 'mg' } : { ...m, metal: m.metal && m.metal !== 'other' ? m.metal : undefined, fineness: undefined, form: undefined };
        const id = await createMaterial(clean, initialQty ? { qty: initialQty } : undefined);
        toast.success('Matière créée.');
        onSaved?.(id);
      }
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={material ? 'Modifier la matière' : 'Nouvelle matière'} description="Le stock se calcule à partir des mouvements : achats, fontes, inventaires.">
        <div className="grid gap-4 sm:grid-cols-2">
          {!material && (
            <Field label="Type" className="sm:col-span-2">
              <NativeSelect value={m.kind} onChange={(e) => { const kind = e.target.value as Material['kind']; set(kind === 'metal' ? { kind, unit: 'mg', metal: 'ag', fineness: 925, form: 'wire' } : { kind, unit: 'piece', metal: undefined, fineness: undefined, form: undefined }); }}>
                {Object.entries(KIND_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </NativeSelect>
            </Field>
          )}
          {isMetal && (
            <>
              <Field label="Métal"><MetalSelect value={m.metal} onChange={(metal) => set({ metal, fineness: isPrecious(metal) ? m.fineness : undefined })} /></Field>
              <Field label="Titre"><FinenessSelect metal={m.metal} value={m.fineness} onChange={(fineness) => set({ fineness })} /></Field>
              <Field label="Forme">
                <NativeSelect value={m.form ?? 'other'} onChange={(e) => set({ form: e.target.value as Material['form'] })}>
                  {Object.entries(FORM_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </NativeSelect>
              </Field>
              <Field label="Dimensions" hint="Ex. 1 mm, 0,8 × 3 mm"><Input value={m.dimensions ?? ''} onChange={(e) => set({ dimensions: e.target.value || undefined })} /></Field>
            </>
          )}
          {!isMetal && (
            <Field label="Unité de stock">
              <NativeSelect value={m.unit} onChange={(e) => set({ unit: e.target.value as Material['unit'] })} disabled={!!material}>
                <option value="piece">{UNIT_LABEL.piece}</option>
                <option value="cm">{UNIT_LABEL.cm}</option>
              </NativeSelect>
            </Field>
          )}
          <Field label="Nom" className="sm:col-span-2">
            <Input value={m.name} placeholder={isMetal ? 'Argent 925 ‰ — fil' : 'Fermoir mousqueton argent'} onChange={(e) => { setNameTouched(true); setM({ ...m, name: e.target.value }); }} />
          </Field>
          <Field label="Seuil d’alerte" hint="Alerte sur Ma journée quand le stock de l’atelier passe dessous.">
            {isMetal
              ? <WeightInput valueMg={m.alertThreshold} onChangeMg={(alertThreshold) => setM({ ...m, alertThreshold })} placeholder="—" />
              : <Input inputMode="numeric" value={m.alertThreshold ?? ''} onChange={(e) => setM({ ...m, alertThreshold: e.target.value ? Math.max(0, Math.round(Number(e.target.value)) || 0) : undefined })} placeholder="—" />}
          </Field>
          <Field label={isMetal ? 'Coût habituel (€ / g)' : 'Coût habituel (€ / unité)'} hint="Utilisé pour le coût de revient.">
            <MoneyInput valueCents={m.defaultUnitCostCents} onChangeCents={(defaultUnitCostCents) => setM({ ...m, defaultUnitCostCents })} placeholder="—" />
          </Field>
          {!material && (
            <Field label="Stock de départ (facultatif)" hint="Écrit au journal comme un ajustement « Stock initial »." className="sm:col-span-2">
              {isMetal
                ? <WeightInput valueMg={initialQty} onChangeMg={setInitialQty} />
                : <Input inputMode="numeric" value={initialQty ?? ''} onChange={(e) => setInitialQty(e.target.value ? Math.max(0, Math.round(Number(e.target.value)) || 0) : undefined)} />}
            </Field>
          )}
        </div>
        <DialogFooter className="mt-5">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={submit}>{material ? 'Enregistrer' : 'Créer la matière'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
