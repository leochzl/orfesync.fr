'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ChevronDown } from 'lucide-react';
import { isPrecious, type Fineness, type Metal } from '@orfesync/metals';
import type { BomLine, Model, Variant } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { addVariant, createModel, updateVariant } from '@/lib/domain/catalog';
import { categoriesOf } from '@/lib/domain/catalog-groups';
import { refPrefixFor } from '@/lib/domain/pieces';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { FilterChips } from '@/components/ui/filter-chips';
import { PhotoPicker } from '@/components/photo-picker';
import { Checkbox, Field, Input, NativeSelect } from '@/components/ui/input';
import { FinenessSelect, MetalSelect, MoneyInput, WeightInput } from '@/components/metal';
import { CollectionInput } from './group-fields';
import { BomEditor, cleanBom } from './bom-editor';

/**
 * Nouveau modèle, pensé pour le téléphone (docs/13_ERGONOMIE.md §10) : les photos d'abord (appareil photo ou
 * photothèque), puis le nom, la catégorie d'un toucher et le prix public. Collection et préfixe sont rangés dans
 * « Plus d'options ». Ouvre la fiche ensuite : déclinaisons, nomenclature et description s'y complètent plus tard.
 */
export function NewModelDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<string[]>([]);
  const [name, setName] = useState('');
  const groups = useTable('catalogGroups');
  const categories = useMemo(() => categoriesOf(groups).filter((c) => !c.hidden), [groups]);
  const [picked, setCategory] = useState<Model['category']>('collier');
  const category = categories.some((c) => c.key === picked) ? picked : categories[0]?.key ?? 'autre';
  const [price, setPrice] = useState<number>();
  const [collection, setCollection] = useState('');
  const [refPrefix, setRefPrefix] = useState('');
  const [more, setMore] = useState(false);
  // Au doigt, pas de clavier d'office : il cacherait la zone photo, premier geste attendu.
  const [fine, setFine] = useState(false);
  useEffect(() => {
    if (open) { setPhotos([]); setName(''); setPrice(undefined); setCollection(''); setRefPrefix(''); setMore(false); setFine(matchMedia('(pointer: fine)').matches); }
  }, [open]);
  const submit = async () => {
    if (!name.trim()) return toast.error('Donnez un nom au modèle.');
    const id = await createModel(db(), { name, category, collection, refPrefix, photoBlobIds: photos, pricePublicCents: price });
    onOpenChange(false);
    router.push(`/modeles/fiche?id=${id}`);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Nouveau modèle" description="Photos, nom et prix : le reste se complète sur la fiche.">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <PhotoPicker ids={photos} onChange={setPhotos} max={10} ordered />
          <Field label="Nom"><Input autoFocus={fine} enterKeyHint="done" autoCapitalize="sentences" value={name} onChange={(e) => setName(e.target.value)} placeholder="Triple lien" /></Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-foreground/90">Catégorie</p>
            <FilterChips<Model['category']> label="Catégorie" value={category} onChange={setCategory}
              options={categories.map((c) => ({ value: c.key, label: c.name }))} className="sm:flex-wrap" />
          </div>
          <Field label="Prix public" hint="Facultatif : vide, il sera calculé d’après la matière et le temps.">
            <MoneyInput valueCents={price} onChangeCents={setPrice} />
          </Field>
          {more ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Collection" hint="Facultatif"><CollectionInput value={collection} onChange={setCollection} placeholder="Été 2027" /></Field>
              <Field label="Préfixe des références" hint={`Ex. ${refPrefixFor({ name: name || 'Triple lien', refPrefix })}-26A-0001. Vide : déduit du nom.`}>
                <Input value={refPrefix} maxLength={4} onChange={(e) => setRefPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className="font-mono uppercase" />
              </Field>
            </div>
          ) : (
            <button type="button" onClick={() => setMore(true)} className="inline-flex min-h-9 items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground pointer-coarse:min-h-11">
              <ChevronDown className="size-4" /> Plus d’options (collection, préfixe des références)
            </button>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit">Créer le modèle</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type VariantForm = {
  label: string;
  size: string;
  finish: string;
  metal?: Metal;
  fineness?: Fineness;
  refWeightMg?: number;
  laborMinutes: string;
  sku: string;
  priceMode: Variant['priceMode'];
  pricePublicCents?: number;
  priceProCents?: number;
  ownBom: boolean;
  bom: BomLine[];
};

const toForm = (v: Variant | undefined, model: Model): VariantForm => ({
  label: v?.label ?? '',
  size: v?.size ?? '',
  finish: v?.finish ?? '',
  metal: v?.metal,
  fineness: v?.fineness,
  refWeightMg: v?.refWeightMg,
  laborMinutes: v?.laborMinutes !== undefined ? String(v.laborMinutes) : '',
  sku: v?.sku ?? '',
  priceMode: v?.priceMode ?? 'computed',
  pricePublicCents: v?.pricePublicCents || undefined,
  priceProCents: v?.priceProCents || undefined,
  ownBom: !!v?.bom?.length,
  bom: v?.bom?.length ? v.bom : model.bom.map((l) => ({ ...l })),
});

/** Ajout ou modification d'une déclinaison (taille, métal, finition, pierre…). */
export function VariantDialog({ model, variant, open, onOpenChange }: { model: Model; variant?: Variant; open: boolean; onOpenChange: (o: boolean) => void }) {
  const w = useWorkshop();
  const [f, setF] = useState<VariantForm>(() => toForm(variant, model));
  useEffect(() => {
    if (open) setF(toForm(variant, model));
  }, [open, variant, model]);
  const set = (patch: Partial<VariantForm>) => setF((cur) => ({ ...cur, ...patch }));
  const submit = async () => {
    const label = f.label.trim() || [f.size, f.finish].filter(Boolean).join(' · ');
    if (!label) return toast.error('Donnez un libellé à la déclinaison (taille, finition…).');
    if (w.preciousMetals && isPrecious(f.metal) && !f.fineness) return toast.error('Indiquez le titre du métal.');
    const labor = f.laborMinutes.trim() === '' ? undefined : Math.max(0, Math.round(Number(f.laborMinutes.replace(',', '.')) || 0));
    const data = {
      label,
      size: f.size.trim() || undefined,
      finish: f.finish.trim() || undefined,
      metal: f.metal,
      fineness: f.metal && isPrecious(f.metal) ? f.fineness : undefined,
      refWeightMg: f.refWeightMg,
      laborMinutes: labor,
      sku: f.sku.trim() || undefined,
      priceMode: f.priceMode,
      pricePublicCents: f.pricePublicCents ?? 0,
      priceProCents: f.priceProCents ?? 0,
      bom: f.ownBom ? cleanBom(f.bom) : undefined,
    };
    if (variant) await updateVariant(db(), variant.id, data);
    else await addVariant(db(), model.id, data);
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide title={variant ? `Déclinaison « ${variant.label} »` : 'Nouvelle déclinaison'} description={model.name}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Libellé" className="sm:col-span-3"><Input autoFocus value={f.label} onChange={(e) => set({ label: e.target.value })} placeholder="T54 · argent poli" /></Field>
            <Field label="Taille"><Input value={f.size} onChange={(e) => set({ size: e.target.value })} placeholder="T54, 42 cm…" /></Field>
            <Field label="Finition, pierre"><Input value={f.finish} onChange={(e) => set({ finish: e.target.value })} placeholder="Poli, martelé, grenat…" /></Field>
            <Field label="Code article" hint="Facultatif"><Input value={f.sku} onChange={(e) => set({ sku: e.target.value })} className="font-mono" /></Field>
            <Field label="Métal"><MetalSelect value={f.metal} onChange={(metal) => set({ metal, fineness: undefined })} /></Field>
            <Field label="Titre"><FinenessSelect key={f.metal ?? ''} metal={f.metal} value={f.fineness} onChange={(fineness) => set({ fineness })} /></Field>
            <Field label="Poids de référence" hint="Poids d’une pièce finie"><WeightInput valueMg={f.refWeightMg} onChangeMg={(refWeightMg) => set({ refWeightMg })} /></Field>
            <Field label="Temps par pièce (min)" hint={`Vide = temps du modèle (${model.laborMinutes} min)`}>
              <Input inputMode="numeric" value={f.laborMinutes} onChange={(e) => set({ laborMinutes: e.target.value })} className="text-right font-mono" />
            </Field>
          </div>
          <div className="space-y-2 border p-3">
            <Checkbox checked={f.ownBom} onChange={(e) => set({ ownBom: e.target.checked })} label="Nomenclature propre à cette déclinaison (sinon celle du modèle)" />
            {f.ownBom && <BomEditor value={f.bom} onChange={(bom) => set({ bom })} />}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Prix" hint={f.priceMode === 'computed' ? 'Mis à jour au prix calculé à chaque lot' : 'Fixé à la main'}>
              <NativeSelect value={f.priceMode} onChange={(e) => set({ priceMode: e.target.value as Variant['priceMode'] })}>
                <option value="computed">Calculé</option>
                <option value="manual">Fixé à la main</option>
              </NativeSelect>
            </Field>
            <Field label="Prix pro"><MoneyInput valueCents={f.priceProCents} onChangeCents={(priceProCents) => set({ priceProCents })} /></Field>
            <Field label="Prix public"><MoneyInput valueCents={f.pricePublicCents} onChangeCents={(pricePublicCents) => set({ pricePublicCents })} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit">{variant ? 'Enregistrer' : 'Ajouter'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
