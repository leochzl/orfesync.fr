'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Archive, ArchiveRestore, Copy, Hammer, MoreHorizontal, Package, Pencil, Plus, Printer, Tag, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatGrams } from '@orfesync/metals';
import type { BomLine, Model, Variant } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useRecord, useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { applyComputedPrice, archiveModel, duplicateVariant, effectiveLabor, updateModel, updateVariant, variantPricing } from '@/lib/domain/catalog';
import { categoriesOf, categoryName } from '@/lib/domain/catalog-groups';
import { CategoryOptions, CollectionInput } from '@/features/catalog/group-fields';
import { modelPieceStats, refPrefixFor } from '@/lib/domain/pieces';
import { usePieceStates } from '@/features/pieces/piece-status';
import { BackToList } from '@/components/ui/list-tools';
import { confirmDialog } from '@/components/ui/confirm';
import { BomEditor, cleanBom } from '@/features/catalog/bom-editor';
import { VariantDialog } from '@/features/catalog/model-dialogs';
import { deleteCatalog } from '@/features/catalog/delete-actions';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { PhotoPicker } from '@/components/photo-picker';
import { availableByVariant } from '@/lib/domain/eshop';
import { isDemo } from '@/lib/demo/mode';
import { useHasSiteOffer } from '@/features/site/use-my-site';
import { ModelOnlineCard } from '@/features/site/site-publish';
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
  const rec = useRecord('models', id);
  const model = rec && !rec.deletedAt ? rec : undefined;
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
  const movements = useTable('movements');
  const [form, setForm] = useState<Form>(() => toForm(model));
  const [bom, setBom] = useState<BomLine[]>(model.bom);
  const [editing, setEditing] = useState<Variant | 'new' | null>(null);
  const router = useRouter();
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
  const siteOffer = useHasSiteOffer() && !isDemo();
  const sellsOnline = siteOffer || !!w.eshop?.enabled;
  // Pièces vendables en ligne (à l'atelier, ni réservées, ni en dépôt, ni au salon), comme le catalogue publié.
  const available = useMemo(() => {
    if (!sellsOnline) return 0;
    const stock = availableByVariant(db());
    return variants.reduce((n, v) => n + Math.max(0, stock.get(v.id) ?? 0), 0);
  }, [sellsOnline, variants, pieces, movements]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => {
    const own = pieces.filter((p) => p.modelId === model.id);
    const ids = new Set(own.map((p) => p.id));
    return modelPieceStats(own, states, movements.filter((m) => !m.deletedAt && m.pieceId && ids.has(m.pieceId))).get(model.id);
  }, [pieces, states, movements, model.id]);
  const pricing = useMemo(() => new Map(variants.map((v) => [v.id, variantPricing(model, v, materials, prices, w.pricing)])), [variants, model, materials, prices, w.pricing]);
  const toReprice = variants.filter((v) => !v.archived && pricing.get(v.id)?.alert);
  const activeVariants = variants.filter((v) => !v.archived).length;
  const noBom = activeVariants > 0 && model.bom.length === 0 && !variants.some((v) => !v.archived && v.bom?.length);

  const applyPrice = async (v: Variant, p: { proCents: number; publicCents: number }) => {
    const before = { proCents: v.priceProCents, publicCents: v.pricePublicCents };
    await applyComputedPrice(db(), v.id, p);
    toast(`Prix de « ${v.label} » : ${money(p.publicCents)}`, { duration: 8000, action: { label: 'Annuler', onClick: () => void applyComputedPrice(db(), v.id, before) } });
  };
  const repriceAll = async () => {
    const ok = await confirmDialog({
      title: `Appliquer le prix calculé à ${toReprice.length} déclinaison${toReprice.length > 1 ? 's' : ''} ?`,
      description: 'Les prix pro et public de ces déclinaisons sont remplacés par le prix calculé. Les pièces déjà fabriquées gardent leur prix (et leur étiquette).',
      confirmLabel: 'Appliquer',
    });
    if (!ok) return;
    for (const v of toReprice) await applyComputedPrice(db(), v.id, pricing.get(v.id)!);
    toast.success(`${toReprice.length} prix mis à jour`);
  };
  const removeModel = async () => {
    if (await deleteCatalog({ modelIds: [model.id] }, model.name)) router.push('/modeles');
  };
  const toggleArchive = async () => {
    const archived = !model.archived;
    await archiveModel(db(), model.id, archived);
    toast(archived ? 'Modèle archivé : il n’apparaît plus dans les listes' : 'Modèle réactivé', { duration: 8000, action: { label: 'Annuler', onClick: () => void archiveModel(db(), model.id, !archived) } });
  };

  const groups = useTable('catalogGroups');
  const allModels = useTable('models');
  const categories = useMemo(() => categoriesOf(groups, allModels), [groups, allModels]);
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
      <BackToList path="/modeles" label="Modèles" />
      <PageHeader
        title={model.name}
        description={[categoryName(groups, model.category), model.collection, model.archived ? 'archivé' : null].filter(Boolean).join(' · ')}
        actions={
          <>
            <Button asChild variant="outline" className="max-sm:hidden"><Link href={`/pieces?modele=${model.id}`}><Package /> {totalStock} en stock</Link></Button>
            <Button variant="outline" className="max-sm:hidden" onClick={toggleArchive}>{model.archived ? <><ArchiveRestore /> Désarchiver</> : <><Archive /> Archiver</>}</Button>
            <Button asChild><Link href={`/fabrication/lot?modele=${model.id}`}><Hammer /> Nouveau lot</Link></Button>
            <Menu>
              <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Plus d’actions"><MoreHorizontal /></Button></MenuTrigger>
              <MenuContent>
                <MenuItem className="sm:hidden" onSelect={() => void toggleArchive()}>{model.archived ? <><ArchiveRestore />Désarchiver</> : <><Archive />Archiver</>}</MenuItem>
                <MenuItem className="text-danger" onSelect={() => void removeModel()}><Trash2 />Supprimer le modèle</MenuItem>
              </MenuContent>
            </Menu>
          </>
        }
      />

      {/* Téléphone : les photos d'abord, à portée de pouce (sur iPad et ordinateur, elles restent dans « Le modèle »). */}
      <Card className="md:hidden">
        <CardBody className="p-3"><PhotoPicker ids={model.photoBlobIds} onChange={(ids) => updateModel(db(), model.id, { photoBlobIds: ids })} max={10} ordered shareName={model.name} /></CardBody>
      </Card>

      <div className="grid grid-cols-2 gap-px border bg-border sm:grid-cols-4">
        {[
          { label: 'En stock', value: totalStock, hint: stats?.away ? `dont ${stats.away} hors atelier` : stats?.valueCents ? money(stats.valueCents) : undefined, href: `/pieces?modele=${model.id}` },
          { label: 'Vendues', value: stats?.sold ?? 0, hint: stats?.lastSoldAt ? `dernière le ${fmtDate(stats.lastSoldAt.slice(0, 10))}` : undefined, href: `/pieces?modele=${model.id}&statut=sold` },
          { label: 'Étiquettes à imprimer', value: stats?.toLabel ?? 0, href: `/pieces?modele=${model.id}&statut=etiquettes`, warn: !!stats?.toLabel },
          { label: 'Manquantes', value: stats?.missing ?? 0, href: `/pieces?modele=${model.id}&statut=missing`, danger: !!stats?.missing },
        ].map((k) => (
          <Link key={k.label} href={k.href} className="bg-surface px-4 py-3 hover:bg-muted/50">
            <p className="text-[12px] text-muted-foreground">{k.label}</p>
            <p className={cn('font-mono text-[20px] tabular-nums', k.warn && 'text-warning', k.danger && 'text-danger')}>{k.value}</p>
            {k.hint && <p className="truncate text-[11.5px] text-muted-foreground">{k.hint}</p>}
          </Link>
        ))}
      </div>

      {(activeVariants === 0 || toReprice.length > 0 || !!stats?.toLabel || noBom) && !model.archived && (
        <div className="divide-y border border-warning/40 bg-warning-soft text-[13.5px]">
          {activeVariants === 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
              <span className="mr-auto font-medium">Aucune déclinaison : ajoutez-en une (taille, métal, finition) pour fabriquer ce modèle.</span>
              <Button size="sm" onClick={() => setEditing('new')}><Plus /> Déclinaison</Button>
            </div>
          )}
          {toReprice.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
              <span className="mr-auto font-medium">{toReprice.length} déclinaison{toReprice.length > 1 ? 's' : ''} vendue{toReprice.length > 1 ? 's' : ''} sous le prix calculé ({toReprice.map((v) => v.label).join(', ')})</span>
              <Button size="sm" variant="outline" onClick={repriceAll}><Wand2 /> Appliquer le prix calculé</Button>
            </div>
          )}
          {!!stats?.toLabel && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
              <span className="mr-auto font-medium">{stats.toLabel} pièce{stats.toLabel > 1 ? 's' : ''} en stock sans étiquette à jour</span>
              <Button asChild size="sm" variant="outline"><Link href={`/pieces/etiquettes?modele=${model.id}`}><Printer /> Imprimer</Link></Button>
            </div>
          )}
          {noBom && (
            <div className="px-3 py-2">Nomenclature vide : le prix calculé ne compte que le temps de travail. Ajoutez la matière et les fournitures ci-dessous.</div>
          )}
        </div>
      )}

      {sellsOnline && !model.archived && <ModelOnlineCard model={model} hasPrice={variants.some((v) => !v.archived && v.pricePublicCents > 0)} available={available} />}

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader title="Le modèle" />
          {/* Champs sur deux colonnes dès que la carte a la place (iPad portrait, grand écran), une seule à côté de la nomenclature sur iPad paysage. */}
          <CardBody className="@container">
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <Field label="Photos" className="max-md:hidden"><PhotoPicker ids={model.photoBlobIds} onChange={(ids) => updateModel(db(), model.id, { photoBlobIds: ids })} max={10} ordered shareName={model.name} /></Field>
              <div className="grid gap-4 @[22rem]:grid-cols-2">
                <Field label="Nom" className="@[22rem]:col-span-2"><Input value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
                <Field label="Catégorie">
                  <NativeSelect value={form.category} onChange={(e) => set({ category: e.target.value as Model['category'] })}>
                    {CategoryOptions({ categories, current: form.category })}
                  </NativeSelect>
                </Field>
                <Field label="Collection"><CollectionInput value={form.collection} onChange={(collection) => set({ collection })} /></Field>
                <Field label="Temps par pièce (min)" hint="Façonnage, polissage, montage">
                  <Input inputMode="numeric" className="text-right font-mono" value={form.laborMinutes} onChange={(e) => set({ laborMinutes: e.target.value })} />
                </Field>
                <Field label="Préfixe des références" hint={`Ex. ${refPrefixFor({ name: form.name, refPrefix: form.refPrefix })}-26A-0001`}>
                  <Input value={form.refPrefix} maxLength={4} className="font-mono uppercase" placeholder={refPrefixFor({ name: form.name })} onChange={(e) => set({ refPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} />
                </Field>
              </div>
              <Field label="Description"><Textarea value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
              {/* Avec l'offre Site, le site remplace la vitrine : « En ligne » suffit (carte « Sur mon site »). */}
              {!siteOffer && <Switch checked={form.published} onCheckedChange={(published) => set({ published })} label="Montrer dans ma vitrine" />}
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
          {/* Téléphone : une ligne par déclinaison ; la toucher l'ouvre (docs/13_ERGONOMIE.md §8 et §10) */}
          <ul className="divide-y border-t md:hidden">
            {variants.map((v) => {
              const p = pricing.get(v.id)!;
              const canApply = (p.publicCents !== v.pricePublicCents || p.proCents !== v.priceProCents) && p.costCents > 0;
              return (
                <li key={v.id} className={cn('flex items-start gap-1 py-1 pr-1.5', v.archived && 'opacity-50')}>
                  <button type="button" onClick={() => setEditing(v)} className="min-w-0 flex-1 px-3 py-1.5 text-left active:bg-muted/60" aria-label={`Modifier ${v.label}`}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate font-medium">{v.label}</span>
                      <span className="shrink-0 text-[12.5px]">{stockByVariant.get(v.id) ?? 0} en stock</span>
                    </span>
                    <span className="block text-[12px] text-muted-foreground">
                      {[v.finish, `${effectiveLabor(model, v)} min`, v.priceMode === 'manual' ? 'prix fixé' : 'prix calculé', v.archived ? 'archivée' : null].filter(Boolean).join(' · ')}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-[12px]"><MetalBadge metal={v.metal} fineness={v.fineness} />{v.refWeightMg ? <span className="text-muted-foreground"><Grams mg={v.refWeightMg} /></span> : null}</span>
                    <span className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 text-[12.5px]">
                      <span className="text-muted-foreground">Actuel</span>
                      <span className="text-right font-mono tabular-nums">{v.pricePublicCents > 0 ? `${money(v.priceProCents)} / ${money(v.pricePublicCents)}` : <span className="font-sans text-muted-foreground">non fixé</span>}</span>
                      <span className="text-muted-foreground">Calculé</span>
                      <span className="text-right font-mono tabular-nums">{money(p.proCents)} / {money(p.publicCents)}</span>
                      <span className="text-muted-foreground">Revient</span>
                      <span className="text-right font-mono tabular-nums">{money(p.costCents)}{p.missingCosts && <span className="font-sans text-warning"> · coût matière inconnu</span>}</span>
                    </span>
                    {p.alert && (
                      <span className="mt-1 block text-[12px] text-danger"><AlertTriangle className="mr-0.5 inline size-3" />Public sous le calculé : −{money(p.alert.gapCents)} ({String(p.alert.gapPct).replace('.', ',')} %)</span>
                    )}
                  </button>
                  <div className="flex shrink-0 flex-col pt-1">
                    {canApply && <Button size="icon" variant="ghost" aria-label={`Appliquer le prix calculé à ${v.label}`} onClick={() => applyPrice(v, p)}><Wand2 /></Button>}
                    <Menu>
                      <MenuTrigger asChild><Button size="icon" variant="ghost" aria-label={`Plus d’actions pour ${v.label}`}><MoreHorizontal /></Button></MenuTrigger>
                      <MenuContent>
                        <MenuItem onSelect={() => setEditing(v)}><Pencil />Modifier</MenuItem>
                        <MenuItem onSelect={() => void duplicateVariant(db(), v.id)}><Copy />Dupliquer</MenuItem>
                        <MenuItem onSelect={() => void updateVariant(db(), v.id, { archived: !v.archived })}>{v.archived ? <><ArchiveRestore />Réactiver</> : <><Archive />Archiver</>}</MenuItem>
                        <MenuItem className="text-danger" onSelect={() => void deleteCatalog({ variantIds: [v.id] }, `${model.name} · ${v.label}`)}><Trash2 />Supprimer</MenuItem>
                      </MenuContent>
                    </Menu>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            {/* iPad portrait : métal et poids sous le nom, revient sous le prix calculé, actions secondaires dans « … » ; tout s'étale dès xl. */}
            <table className="w-full min-w-[560px] text-[13.5px]">
              <thead className="border-y bg-muted/50 text-left text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Déclinaison</th>
                  <th className="hidden px-3 py-2 font-medium xl:table-cell">Métal</th>
                  <th className="hidden px-3 py-2 text-right font-medium xl:table-cell">Poids réf.</th>
                  <th className="hidden px-3 py-2 text-right font-medium lg:table-cell">Revient</th>
                  <th className="px-3 py-2 text-right font-medium">Calculé <span className="whitespace-nowrap">(pro / public)</span></th>
                  <th className="px-3 py-2 text-right font-medium">Actuel <span className="whitespace-nowrap">(pro / public)</span></th>
                  <th className="px-3 py-2 text-right font-medium">Stock</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {variants.map((v) => {
                  const p = pricing.get(v.id)!;
                  return (
                    <tr key={v.id} className={cn(v.archived && 'opacity-50')}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium">{v.label}</p>
                        <p className="text-[12px] text-muted-foreground">
                          {[v.finish, v.sku, `${effectiveLabor(model, v)} min`, v.bom?.length ? 'nomenclature propre' : null, v.priceMode === 'manual' ? 'prix fixé' : 'prix calculé', v.archived ? 'archivée' : null].filter(Boolean).join(' · ')}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] xl:hidden"><MetalBadge metal={v.metal} fineness={v.fineness} />{v.refWeightMg ? <span className="text-muted-foreground"><Grams mg={v.refWeightMg} /></span> : null}</div>
                      </td>
                      <td className="hidden px-3 py-2.5 xl:table-cell"><MetalBadge metal={v.metal} fineness={v.fineness} /></td>
                      <td className="hidden px-3 py-2.5 text-right xl:table-cell"><Grams mg={v.refWeightMg} /></td>
                      <td className="hidden px-3 py-2.5 text-right font-mono tabular-nums lg:table-cell" title={`Matière et fournitures ${money(p.materialCents)} · temps ${money(p.laborCents)}`}>
                        {money(p.costCents)}
                        {p.missingCosts && <p className="font-sans text-[11px] text-warning">coût matière inconnu</p>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        <span className="whitespace-nowrap">{money(p.proCents)} /</span> <span className="whitespace-nowrap">{money(p.publicCents)}</span>
                        <p className="font-sans text-[11.5px] text-muted-foreground lg:hidden">revient {money(p.costCents)}{p.missingCosts && <span className="text-warning"> · coût matière inconnu</span>}</p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {v.pricePublicCents > 0 ? <><span className="whitespace-nowrap">{money(v.priceProCents)} /</span> <span className="whitespace-nowrap">{money(v.pricePublicCents)}</span></> : <span className="font-sans text-muted-foreground">non fixé</span>}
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
                            <Button size="icon-sm" variant="ghost" title="Appliquer le prix calculé" aria-label="Appliquer le prix calculé" onClick={() => applyPrice(v, p)}><Wand2 /></Button>
                          )}
                          <Button size="icon-sm" variant="ghost" title="Modifier" aria-label="Modifier" onClick={() => setEditing(v)}><Pencil /></Button>
                          <Button size="icon-sm" variant="ghost" className="hidden xl:inline-flex" title="Dupliquer" aria-label="Dupliquer" onClick={() => duplicateVariant(db(), v.id)}><Copy /></Button>
                          <Button size="icon-sm" variant="ghost" className="hidden xl:inline-flex" title={v.archived ? 'Réactiver' : 'Archiver'} aria-label={v.archived ? 'Réactiver' : 'Archiver'} onClick={() => updateVariant(db(), v.id, { archived: !v.archived })}>{v.archived ? <ArchiveRestore /> : <Archive />}</Button>
                          <Button size="icon-sm" variant="ghost" className="hidden text-danger xl:inline-flex" title="Supprimer" aria-label={`Supprimer ${v.label}`} onClick={() => void deleteCatalog({ variantIds: [v.id] }, `${model.name} · ${v.label}`)}><Trash2 /></Button>
                          <Menu>
                            <MenuTrigger asChild><Button size="icon-sm" variant="ghost" className="xl:hidden" aria-label={`Plus d’actions pour ${v.label}`}><MoreHorizontal /></Button></MenuTrigger>
                            <MenuContent>
                              <MenuItem onSelect={() => void duplicateVariant(db(), v.id)}><Copy />Dupliquer</MenuItem>
                              <MenuItem onSelect={() => void updateVariant(db(), v.id, { archived: !v.archived })}>{v.archived ? <><ArchiveRestore />Réactiver</> : <><Archive />Archiver</>}</MenuItem>
                              <MenuItem className="text-danger" onSelect={() => void deleteCatalog({ variantIds: [v.id] }, `${model.name} · ${v.label}`)}><Trash2 />Supprimer</MenuItem>
                            </MenuContent>
                          </Menu>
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
