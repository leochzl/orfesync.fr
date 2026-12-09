'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, Archive, ArchiveRestore, ArrowLeft, Copy, Hammer, Package, Pencil, Plus, Tag, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatGrams } from '@orfesync/metals';
import type { BomLine, Model, Variant } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useRecord, useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { MODEL_CATEGORIES, applyComputedPrice, archiveModel, duplicateVariant, effectiveLabor, updateModel, updateVariant, variantPricing } from '@/lib/domain/catalog';
import { refPrefixFor } from '@/lib/domain/pieces';
import { usePieceStates } from '@/features/pieces/piece-status';
import { BomEditor, cleanBom } from '@/features/catalog/bom-editor';
import { VariantDialog } from '@/features/catalog/model-dialogs';
import { PhotoPicker } from '@/components/photo-picker';
import { Grams, MetalBadge, StatusPill } from '@/components/metal';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, Switch, Textarea } from '@/components/ui/input';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><ModelSheet /></Suspense>;
}

type Form = Pick<Model, 'name' | 'category' | 'published'> & { collection: string; description: string; refPrefix: string; laborMinutes: string };
const toForm = (m: Model): Form => ({
  name: m.name,
  category: m.category,
  published: m.published,
  collection: m.collection ?? '',
  description: m.description ?? '',
  refPrefix: m.refPrefix ?? '',
  laborMinutes: String(m.laborMinutes ?? 0),
});

function ModelSheet() {
  const id = useSearchParams().get('id');
  const model = useRecord('models', id);
  const models = useTable('models');
  if (!id || (!model && models.length > 0)) {
    return (
      <Card>
        <EmptyState title="Modèle introuvable" action={<Button asChild variant="outline"><Link href="/modeles">Retour aux modèles</Link></Button>} />
      </Card>
    );
  }
  if (!model) return null;
  return <ModelDetail model={model} />;
}

function ModelDetail({ model }: { model: Model }) {
  const w = useWorkshop();
  const { prices } = useMetalPrices();
  const materials = useById('materials');
  const allVariants = useTable('variants');
  const pieces = useTable('pieces');
  const batches = useTable('productionBatches');
  const states = usePieceStates();
  const [form, setForm] = useState<Form>(() => toForm(model));
  const [bom, setBom] = useState<BomLine[]>(model.bom);
  const [editing, setEditing] = useState<Variant | 'new' | null>(null);
  useEffect(() => {
    setForm(toForm(model));
    setBom(model.bom);
  }, [model.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const variants = useMemo(() => allVariants.filter((v) => v.modelId === model.id && !v.deletedAt).sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.label.localeCompare(b.label, 'fr', { numeric: true })), [allVariants, model.id]);
  const stockByVariant = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of pieces) {
      if (p.modelId !== model.id || !p.variantId) continue;
      const s = states.get(p.id);
      if (s?.inStock) m.set(p.variantId, (m.get(p.variantId) ?? 0) + s.qty);
    }
    return m;
  }, [pieces, states, model.id]);
  const modelBatches = useMemo(() => batches.filter((b) => !b.deletedAt && b.modelId === model.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8), [batches, model.id]);
  const totalStock = [...stockByVariant.values()].reduce((s, n) => s + n, 0);

  const dirty = JSON.stringify(toForm(model)) !== JSON.stringify(form);
  const bomDirty = JSON.stringify(cleanBom(bom)) !== JSON.stringify(model.bom);
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }));

  const save = async () => {
    if (!form.name.trim()) return toast.error('Le modèle doit avoir un nom.');
    await updateModel(db(), model.id, {
      name: form.name.trim(),
      category: form.category,
      published: form.published,
      collection: form.collection.trim() || undefined,
      description: form.description.trim() || undefined,
      refPrefix: form.refPrefix.trim() || undefined,
      laborMinutes: Math.max(0, Math.round(Number(form.laborMinutes.replace(',', '.')) || 0)),
    });
    toast.success('Modèle enregistré');
  };
  const saveBom = async () => {
    const clean = cleanBom(bom);
    await updateModel(db(), model.id, { bom: clean });
    setBom(clean);
    toast.success('Nomenclature enregistrée');
  };

  return (
    <div className="space-y-5">
      <Link href="/modeles" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> Modèles</Link>
      <PageHeader
        title={model.name}
        description={[MODEL_CATEGORIES.find(([v]) => v === model.category)?.[1], model.collection, model.archived ? 'archivé' : null].filter(Boolean).join(' · ')}
        actions={
          <>
            <Button asChild variant="outline"><Link href={`/pieces?modele=${model.id}`}><Package /> {totalStock} en stock</Link></Button>
            <Button variant="outline" onClick={() => archiveModel(db(), model.id, !model.archived)}>{model.archived ? <><ArchiveRestore /> Désarchiver</> : <><Archive /> Archiver</>}</Button>
            <Button asChild><Link href={`/fabrication/lot?modele=${model.id}`}><Hammer /> Nouveau lot</Link></Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title="Le modèle" />
          <CardBody>
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <Field label="Photos"><PhotoPicker ids={model.photoBlobIds} onChange={(ids) => updateModel(db(), model.id, { photoBlobIds: ids })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nom" className="sm:col-span-2"><Input value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
                <Field label="Catégorie">
                  <NativeSelect value={form.category} onChange={(e) => set({ category: e.target.value as Model['category'] })}>
                    {MODEL_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </NativeSelect>
                </Field>
                <Field label="Collection"><Input value={form.collection} onChange={(e) => set({ collection: e.target.value })} /></Field>
                <Field label="Temps par pièce (min)" hint="Façonnage, polissage, montage">
                  <Input inputMode="numeric" className="text-right font-mono" value={form.laborMinutes} onChange={(e) => set({ laborMinutes: e.target.value })} />
                </Field>
                <Field label="Préfixe des références" hint={`Ex. ${refPrefixFor({ name: form.name, refPrefix: form.refPrefix })}-26A-0001`}>
                  <Input value={form.refPrefix} maxLength={4} className="font-mono uppercase" placeholder={refPrefixFor({ name: form.name })} onChange={(e) => set({ refPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
                </Field>
              </div>
              <Field label="Description"><Textarea value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
              <Switch checked={form.published} onCheckedChange={(published) => set({ published })} label="Montrer dans ma vitrine" />
              {dirty && (
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setForm(toForm(model))}>Annuler</Button>
                  <Button type="submit">Enregistrer</Button>
                </div>
              )}
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Nomenclature" description="Matière et fournitures pour UNE pièce. Sert au prix calculé et aux quantités proposées dans un lot ; la matière réelle se pèse au lot." />
          <CardBody className="space-y-3">
            <BomEditor value={bom} onChange={setBom} />
            {bomDirty && (
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setBom(model.bom)}>Annuler</Button>
                <Button onClick={saveBom}>Enregistrer la nomenclature</Button>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Déclinaisons"
          description={`Prix calculé = coût de revient (matière ${prices.length ? 'au cours du jour' : 'au coût d’achat'} + temps à ${money(w.pricing.hourlyRateCents)}/h) × coefficients pro ${String(w.pricing.coefPro).replace('.', ',')} et public ${String(w.pricing.coefPublic).replace('.', ',')}.`}
          action={<Button size="sm" variant="outline" onClick={() => setEditing('new')}><Plus /> Déclinaison</Button>}
        />
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-[13.5px]">
              <thead className="border-y bg-muted/50 text-left text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Déclinaison</th>
                  <th className="px-3 py-2 font-medium">Métal</th>
                  <th className="px-3 py-2 text-right font-medium">Poids réf.</th>
                  <th className="px-3 py-2 text-right font-medium">Revient</th>
                  <th className="px-3 py-2 text-right font-medium">Calculé (pro / public)</th>
                  <th className="px-3 py-2 text-right font-medium">Actuel (pro / public)</th>
                  <th className="px-3 py-2 text-right font-medium">Stock</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {variants.map((v) => {
                  const p = variantPricing(model, v, materials, prices, w.pricing);
                  return (
                    <tr key={v.id} className={cn(v.archived && 'opacity-50')}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium">{v.label}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {[v.finish, v.sku, `${effectiveLabor(model, v)} min`, v.bom?.length ? 'nomenclature propre' : null, v.priceMode === 'manual' ? 'prix fixé' : 'prix calculé', v.archived ? 'archivée' : null].filter(Boolean).join(' · ')}
                        </p>
                      </td>
                      <td className="px-3 py-2.5"><MetalBadge metal={v.metal} fineness={v.fineness} /></td>
                      <td className="px-3 py-2.5 text-right"><Grams mg={v.refWeightMg} /></td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums" title={`Matière et fournitures ${money(p.materialCents)} · temps ${money(p.laborCents)}`}>
                        {money(p.costCents)}
                        {p.missingCosts && <p className="font-sans text-[11px] text-warning">coût matière inconnu</p>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{money(p.proCents)} / {money(p.publicCents)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {v.pricePublicCents > 0 ? `${money(v.priceProCents)} / ${money(v.pricePublicCents)}` : <span className="font-sans text-muted-foreground">non fixé</span>}
                        {p.alert && (
                          <p className="font-sans text-[11.5px] text-danger" title="Le prix public actuel est sous le prix calculé">
                            <AlertTriangle className="mr-0.5 inline size-3" />−{money(p.alert.gapCents)} ({String(p.alert.gapPct).replace('.', ',')} %)
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{stockByVariant.get(v.id) ?? 0}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-0.5">
                          {(p.publicCents !== v.pricePublicCents || p.proCents !== v.priceProCents) && p.costCents > 0 && (
                            <Button size="icon-sm" variant="ghost" title="Appliquer le prix calculé" aria-label="Appliquer le prix calculé" onClick={async () => { await applyComputedPrice(db(), v.id, p); toast.success(`Prix de « ${v.label} » mis à jour`); }}><Wand2 /></Button>
                          )}
                          <Button size="icon-sm" variant="ghost" title="Modifier" aria-label="Modifier" onClick={() => setEditing(v)}><Pencil /></Button>
                          <Button size="icon-sm" variant="ghost" title="Dupliquer" aria-label="Dupliquer" onClick={() => duplicateVariant(db(), v.id)}><Copy /></Button>
                          <Button size="icon-sm" variant="ghost" title={v.archived ? 'Réactiver' : 'Archiver'} aria-label={v.archived ? 'Réactiver' : 'Archiver'} onClick={() => updateVariant(db(), v.id, { archived: !v.archived })}>{v.archived ? <ArchiveRestore /> : <Archive />}</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!variants.length && <EmptyState icon={<Tag />} title="Aucune déclinaison" description="Ajoutez au moins une déclinaison (taille, métal, finition) pour fabriquer ce modèle." />}
        </CardBody>
      </Card>

      {modelBatches.length > 0 && (
        <Card>
          <CardHeader title="Derniers lots" icon={<Hammer />} />
          <CardBody className="divide-y p-0">
            {modelBatches.map((b) => (
              <Link key={b.id} href={`/fabrication/lot?id=${b.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                <span className="font-mono text-xs">{b.number}</span>
                <span className="flex-1 text-[13px] text-muted-foreground">{fmtDate(b.at.slice(0, 10))} · {b.lines.reduce((s, l) => s + l.qty, 0)} pièces · {b.materialsUsed.filter((m) => materials.get(m.materialId)?.unit === 'mg').map((m) => formatGrams(m.qty)).join(' + ') || 'sans pesée'}</span>
                {b.cancelledAt ? <StatusPill tone="danger">Annulé</StatusPill> : b.status === 'draft' ? <StatusPill tone="warning">Brouillon</StatusPill> : b.costPerUnitCents !== undefined && <span className="font-mono text-[13px]">{money(b.costPerUnitCents)}/pce</span>}
              </Link>
            ))}
          </CardBody>
        </Card>
      )}

      <VariantDialog model={model} variant={editing && editing !== 'new' ? editing : undefined} open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} />
    </div>
  );
}
