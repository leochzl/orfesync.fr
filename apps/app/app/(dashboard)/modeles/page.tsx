'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowDown, FolderInput, FolderTree, Globe, ImageOff, Plus, Printer, Shapes, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { setOnline } from '@/lib/domain/eshop';
import { isDemo } from '@/lib/demo/mode';
import { useHasSiteOffer } from '@/features/site/use-my-site';
import { SitePublishBar } from '@/features/site/site-publish';
import { useById, useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { variantPricing } from '@/lib/domain/catalog';
import { categoriesOf, collectionKey, collectionsOf } from '@/lib/domain/catalog-groups';
import { FileModelsDialog } from '@/features/catalog/file-models-dialog';
import { modelPieceStats } from '@/lib/domain/pieces';
import { needsLabel } from '@/lib/domain/labels';
import { usePieceStates } from '@/features/pieces/piece-status';
import { FiltersButton, usePhoneFilters, useRememberList } from '@/components/ui/list-tools';
import { NewModelDialog } from '@/features/catalog/model-dialogs';
import { deleteCatalog } from '@/features/catalog/delete-actions';
import { BlobImage } from '@/components/photo-picker';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { StatusPill } from '@/components/metal';
import { cn, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><ModelsPage /></Suspense>;
}

type View = 'actifs' | 'stock' | 'sans-stock' | 'prix' | 'etiquettes' | 'en-ligne' | 'hors-ligne' | 'vitrine' | 'archives';
const SORTS = [
  ['nom', 'Nom'],
  ['stock', 'Stock décroissant'],
  ['ventes', 'Les plus vendues'],
  ['prix', 'Prix décroissant'],
  ['recents', 'Plus récents'],
] as const;
type Row = {
  m: import('@orfesync/db-local').Model; variants: number; alert: number;
  stock: number; sold: number; away: number; toLabel: number; missing: number; value: number; min: number; max: number; text: string;
};

/** Vignette du modèle (une seule photo), case grise sans photo. */
function Thumb({ id, className }: { id?: string; className?: string }) {
  return (
    <div className={cn('grid shrink-0 place-items-center overflow-hidden border bg-muted text-muted-foreground/60', className)}>
      {id ? <BlobImage id={id} thumb className="size-full object-cover" /> : <ImageOff className="size-4" aria-hidden />}
    </div>
  );
}

const priceText = (r: Row) => (r.min > 0 ? (r.min === r.max ? money(r.min) : `${money(r.min)} – ${money(r.max)}`) : '—');

/** Ce qui demande une action, visible sur la ligne (docs/13_ERGONOMIE.md §0). */
function Pills({ r, online, showcase }: { r: Row; online: boolean; showcase: boolean }) {
  return (
    <>
      {r.variants === 0 && <StatusPill tone="warning">Sans déclinaison</StatusPill>}
      {r.alert > 0 && <StatusPill tone="warning"><AlertTriangle className="mr-1 size-3" />Prix à revoir</StatusPill>}
      {r.toLabel > 0 && <StatusPill tone="warning">{r.toLabel} étiquette{r.toLabel > 1 ? 's' : ''}</StatusPill>}
      {r.missing > 0 && <StatusPill tone="danger">{r.missing} manquante{r.missing > 1 ? 's' : ''}</StatusPill>}
      {online && r.m.online && <StatusPill tone="success">En ligne</StatusPill>}
      {showcase && r.m.published && <StatusPill tone="primary">Vitrine</StatusPill>}
      {r.m.archived && <StatusPill>Archivé</StatusPill>}
    </>
  );
}

function ModelsPage() {
  const router = useRouter();
  const w = useWorkshop();
  const models = useTable('models');
  const variants = useTable('variants');
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const materials = useById('materials');
  const states = usePieceStates();
  const { prices } = useMetalPrices();
  const [q, setQ] = useState('');
  const [view, setView] = useUrlParam<string>('vue', 'actifs');
  const [category, setCategory] = useUrlParam<string>('categorie', '');
  const [collection, setCollection] = useUrlParam<string>('collection', '');
  const phoneFilters = usePhoneFilters([category, collection].filter(Boolean).length);
  const [sort, setSort] = useUrlParam<string>('tri', 'nom');
  const [creating, setCreating] = useState(false);
  // Menu « + » → /modeles?nouveau=1 : ouvre directement la création (photos d'abord)
  const [nouveau, setNouveau] = useUrlParam<string>('nouveau', '');
  useEffect(() => { if (nouveau) { setCreating(true); setNouveau(''); } }, [nouveau, setNouveau]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useRememberList('/modeles');
  const siteOffer = useHasSiteOffer() && !isDemo();
  const sellsOnline = siteOffer || !!w.eshop?.enabled;

  const groups = useTable('catalogGroups');
  const categories = useMemo(() => categoriesOf(groups, models), [groups, models]);
  const categoryNames = useMemo(() => new Map(categories.map((c) => [c.key, c.name])), [categories]);
  const nameOf = (c: string) => categoryNames.get(c) ?? 'Autre';
  const collections = useMemo(() => collectionsOf(groups, models), [groups, models]);
  const [filing, setFiling] = useState(false);
  const stats = useMemo(() => modelPieceStats(pieces, states, movements.filter((m) => !m.deletedAt)), [pieces, states, movements]);

  // Une passe par modèle, indépendante des filtres et de la recherche.
  const base = useMemo((): Row[] => {
    const byModel = new Map<string, typeof variants>();
    for (const v of variants) if (!v.deletedAt && !v.archived) (byModel.get(v.modelId) ?? byModel.set(v.modelId, []).get(v.modelId)!).push(v);
    return models.filter((m) => !m.deletedAt).map((m) => {
      const vs = byModel.get(m.id) ?? [];
      const publics = vs.map((v) => v.pricePublicCents).filter((c) => c > 0);
      const alert = vs.filter((v) => variantPricing(m, v, materials, prices, w.pricing).alert).length;
      const st = stats.get(m.id);
      return {
        m, variants: vs.length, alert,
        stock: st?.stock ?? 0, sold: st?.sold ?? 0, away: st?.away ?? 0, toLabel: st?.toLabel ?? 0, missing: st?.missing ?? 0, value: st?.valueCents ?? 0,
        min: publics.length ? Math.min(...publics) : 0, max: publics.length ? Math.max(...publics) : 0,
        text: [m.name, m.collection, categoryNames.get(m.category), ...vs.map((v) => `${v.label} ${v.sku ?? ''} ${v.finish ?? ''}`)].filter(Boolean).join(' '),
      };
    });
  }, [models, variants, materials, prices, w.pricing, stats, categoryNames]);

  const inView = (r: (typeof base)[number], v: string) => {
    if (v === 'archives') return !!r.m.archived;
    if (r.m.archived) return false;
    if (v === 'stock') return r.stock > 0;
    if (v === 'sans-stock') return r.stock === 0;
    if (v === 'prix') return r.alert > 0;
    if (v === 'etiquettes') return r.toLabel > 0;
    if (v === 'en-ligne') return !!r.m.online;
    if (v === 'hors-ligne') return !r.m.online;
    if (v === 'vitrine') return r.m.published;
    return true;
  };
  const scoped = useMemo(() => base.filter((r) => (!category || r.m.category === category) && (!collection || collectionKey(r.m.collection) === collectionKey(collection))), [base, category, collection]);
  const count = (v: View) => scoped.filter((r) => inView(r, v)).length;
  const rows = useMemo(() => {
    const list = scoped.filter((r) => inView(r, view) && matches(r.text, q));
    const byName = (a: (typeof list)[number], b: (typeof list)[number]) => a.m.name.localeCompare(b.m.name, 'fr');
    const cmp: Record<string, (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
      stock: (a, b) => b.stock - a.stock || byName(a, b),
      ventes: (a, b) => b.sold - a.sold || byName(a, b),
      prix: (a, b) => b.max - a.max || byName(a, b),
      recents: (a, b) => b.m.createdAt.localeCompare(a.m.createdAt) || byName(a, b),
    };
    return list.sort(cmp[sort] ?? byName);
  }, [scoped, view, q, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pièces de chaque modèle : en stock, et à étiqueter (jamais étiquetées ou prix changé)
  const piecesOf = useMemo(() => {
    const out = new Map<string, { stock: string[]; todo: string[] }>();
    for (const p of pieces) {
      if (p.deletedAt || !p.modelId) continue;
      const st = states.get(p.id);
      if (!st?.inStock) continue;
      const e = out.get(p.modelId) ?? out.set(p.modelId, { stock: [], todo: [] }).get(p.modelId)!;
      e.stock.push(p.id);
      if (needsLabel(p, st)) e.todo.push(p.id);
    }
    return out;
  }, [pieces, states]);
  const pickedRows = rows.filter((r) => selected.has(r.m.id));
  const pieceIds = (list: Row[], k: 'stock' | 'todo') => list.flatMap((r) => piecesOf.get(r.m.id)?.[k] ?? []);
  const pickedTodo = pieceIds(pickedRows, 'todo');
  const pickedStock = pieceIds(pickedRows, 'stock');
  const viewTodo = view === 'etiquettes' ? pieceIds(rows, 'todo') : [];
  const allPicked = rows.length > 0 && pickedRows.length === rows.length;
  const headBox = useRef<HTMLInputElement>(null);
  useEffect(() => { if (headBox.current) headBox.current.indeterminate = pickedRows.length > 0 && !allPicked; }, [pickedRows.length, allPicked]);
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const labelsHref = (ids: string[]) => `/pieces/etiquettes?ids=${ids.join(',')}`;
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

  const totals = rows.reduce((t, r) => ({ stock: t.stock + r.stock, value: t.value + r.value }), { stock: 0, value: 0 });
  const chips = ([
    { value: 'actifs', label: 'Actifs' },
    { value: 'stock', label: 'Avec stock' },
    { value: 'sans-stock', label: 'Sans stock' },
    { value: 'prix', label: 'Prix à revoir', tone: 'warning' },
    { value: 'etiquettes', label: 'Étiquettes à imprimer', tone: 'warning', optional: true },
    ...(sellsOnline ? [{ value: 'en-ligne', label: 'En ligne', tone: 'primary' }, { value: 'hors-ligne', label: 'Hors ligne', optional: true }] as const : []),
    ...(siteOffer ? [] : [{ value: 'vitrine', label: 'En vitrine', optional: true }] as const),
    { value: 'archives', label: 'Archivés', optional: true },
  ] as const).map((c) => ({ ...c, count: count(c.value) })).filter((c) => !('optional' in c) || c.count > 0 || c.value === view);
  const anyModel = base.length > 0;
  const filtered = view !== 'actifs' || !!category || !!collection || !!q.trim();
  const clearFilters = () => { setQ(''); router.replace('/modeles', { scroll: false }); };

  const open = (id: string) => router.push(`/modeles/fiche?id=${id}`);
  /** En ligne / hors ligne pour plusieurs modèles, avec « Annuler » (docs/13_ERGONOMIE.md §1). */
  const putOnline = async (ids: string[], v: boolean) => {
    const before = ids.filter((id) => !!models.find((m) => m.id === id)?.online !== v);
    await setOnline(db(), before, v);
    toast(v ? `${plural(before.length, 'modèle mis', 'modèles mis')} en ligne${siteOffer ? ' : publiez pour mettre le site à jour' : ''}.` : `${plural(before.length, 'modèle retiré', 'modèles retirés')} de la vente en ligne.`, { duration: 8000, action: { label: 'Annuler', onClick: () => void setOnline(db(), before, !v) } });
    setSelected(new Set());
  };
  /** En-tête de colonne qui trie (même réglage que le sélecteur « Tri »). */
  const sortHead = (k: string, children: React.ReactNode, className?: string) => (
    <th key={k} className={cn('px-3 py-2 font-medium', className)} aria-sort={sort === k ? (k === 'nom' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => setSort(k)} className={cn('inline-flex items-center gap-1 hover:text-foreground', sort === k && 'text-foreground')}>
        {children}{sort === k && <ArrowDown className={cn('size-3', k === 'nom' && 'rotate-180')} aria-hidden />}
      </button>
    </th>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Modèles"
        description="Vos créations, leurs déclinaisons (taille, métal, finition) et leur prix."
        actions={<><DataMenu entity="catalog" /><Button asChild variant="outline"><Link href="/modeles/categories" aria-label="Catégories et collections"><FolderTree /><span className="max-sm:hidden">Catégories &amp; collections</span></Link></Button><Button onClick={() => setCreating(true)}><Plus /> Nouveau modèle</Button></>}
      />
      {siteOffer && <SitePublishBar />}
      {anyModel && (
        // Recherche, vues et filtres restent en haut pendant qu'on fait défiler la liste
        <div className="sticky -top-5 z-20 -mx-3 sm:-mx-4 space-y-2 border-b bg-background px-3 sm:px-4 py-2.5 sm:-top-6 md:-mx-6 md:px-6 lg:-top-8 lg:-mx-8 lg:px-8">
          <FilterChips label="Vue des modèles" value={view} onChange={(v) => setView(v)} options={chips} />
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:min-w-56 sm:flex-1">
              <SearchInput value={q} onChange={setQ} placeholder="Nom, collection, déclinaison, référence…" className="min-w-0 flex-1" />
              <FiltersButton {...phoneFilters} />
            </div>
            <div className={cn('grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto', phoneFilters.hiddenClass)}>
              <NativeSelect aria-label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 min-w-0 text-[13px] sm:w-44 pointer-coarse:h-11">
                <option value="">Catégories</option>
                {categories.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
              </NativeSelect>
              <NativeSelect aria-label="Collection" value={collection} onChange={(e) => setCollection(e.target.value)} disabled={!collections.length} className="h-9 min-w-0 text-[13px] sm:w-44 pointer-coarse:h-11">
                <option value="">Collections</option>
                {collections.map((c) => <option key={c.key} value={c.name}>{c.name}</option>)}
              </NativeSelect>
              <NativeSelect aria-label="Trier par" value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 min-w-0 text-[13px] sm:w-44 pointer-coarse:h-11">
                {SORTS.map(([v, l]) => <option key={v} value={v}>Tri : {l}</option>)}
              </NativeSelect>
            </div>
          </div>
          {pickedRows.length > 0 ? (
            // Actions sur les modèles cochés (étiquettes de leurs pièces en stock)
            <div className="flex flex-wrap items-center gap-2 border bg-surface px-3 py-2 shadow-sheet">
              <span className="mr-auto text-[13.5px] font-medium">{plural(pickedRows.length, 'modèle sélectionné', 'modèles sélectionnés')}</span>
              {pickedStock.length === 0 ? <span className="text-[12.5px] text-muted-foreground">Aucune pièce en stock</span>
                : pickedTodo.length === pickedStock.length || pickedTodo.length === 0
                  // Un seul bouton quand « à imprimer » et « toutes en stock » donneraient la même chose
                  ? <Button asChild size="sm"><Link href={labelsHref(pickedStock)}><Printer /> {pickedTodo.length ? 'Imprimer les étiquettes' : 'Réimprimer les étiquettes'} ({pickedStock.length})</Link></Button>
                  : <>
                      <Button asChild size="sm"><Link href={labelsHref(pickedTodo)}><Printer /> Étiquettes à imprimer ({pickedTodo.length})</Link></Button>
                      <Button asChild size="sm" variant="outline"><Link href={labelsHref(pickedStock)}>Toutes en stock ({pickedStock.length})</Link></Button>
                    </>}
              {sellsOnline && (pickedRows.some((r) => !r.m.online)
                ? <Button size="sm" variant="outline" onClick={() => void putOnline(pickedRows.map((r) => r.m.id), true)}><Globe /> Mettre en ligne</Button>
                : <Button size="sm" variant="outline" onClick={() => void putOnline(pickedRows.map((r) => r.m.id), false)}><Globe /> Retirer de la vente en ligne</Button>)}
              <Button size="sm" variant="outline" onClick={() => setFiling(true)}><FolderInput /> Ranger</Button>
              <Button size="sm" variant="outline" className="text-danger" onClick={async () => { if (await deleteCatalog({ modelIds: pickedRows.map((r) => r.m.id) }, pickedRows.length === 1 ? pickedRows[0]!.m.name : undefined)) setSelected(new Set()); }}><Trash2 /> Supprimer</Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Désélectionner</Button>
            </div>
          ) : viewTodo.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border border-warning/40 bg-warning-soft px-3 py-2 text-[13.5px]">
              <span className="mr-auto">{plural(viewTodo.length, 'pièce en stock sans étiquette', 'pièces en stock sans étiquette')} ou dont le prix a changé.</span>
              <Button asChild size="sm"><Link href={labelsHref(viewTodo)}><Printer /> Tout imprimer ({viewTodo.length})</Link></Button>
            </div>
          )}
        </div>
      )}
      <Card>
        {rows.length === 0 ? (
          anyModel ? (
            <EmptyState
              icon={<Shapes />}
              title={q.trim() ? 'Aucun résultat' : view === 'prix' ? 'Aucun prix à revoir' : 'Rien dans ce filtre'}
              action={filtered && <Button variant="outline" onClick={clearFilters}>Effacer les filtres</Button>}
            />
          ) : (
            <EmptyState
              icon={<Shapes />}
              title="Aucun modèle pour l’instant"
              description="Créez un modèle, ses déclinaisons et sa nomenclature : le prix se calcule tout seul. Vous vendez déjà en ligne ? Importez votre catalogue (Import & export) : photos, prix et déclinaisons sont repris."
              action={<Button onClick={() => setCreating(true)}><Plus /> Créer mon premier modèle</Button>}
            />
          )
        ) : (
          <>
            {/* Téléphone : lignes compactes */}
            <ul className="divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.m.id}>
                  <Link href={`/modeles/fiche?id=${r.m.id}`} className="flex items-start gap-3 px-3 py-2.5 active:bg-muted/60">
                    <Thumb id={r.m.photoBlobIds[0]} className="size-14" />
                    {/* Prix et stock en bout de ligne du nom : les pastilles gardent toute la largeur (pas d'empilement) */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="min-w-0 truncate font-medium">{r.m.name}</p>
                        <p className="shrink-0 font-mono text-[13px] tabular-nums">{priceText(r)}</p>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="min-w-0 truncate text-[12.5px] text-muted-foreground">{nameOf(r.m.category)}{r.m.collection ? ` · ${r.m.collection}` : ''}</p>
                        <p className={cn('shrink-0 text-[12.5px]', r.stock ? 'font-medium' : 'text-muted-foreground')}>{r.stock} en stock</p>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5 empty:hidden"><Pills r={r} online={sellsOnline} showcase={!siteOffer} /></div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {/* iPad et ordinateur : tableau */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-[13.5px]">
                <thead className="border-b text-left text-[12px] text-muted-foreground">
                  <tr>
                    <th className="w-10 py-2 pl-4">
                      <label className="flex shrink-0 cursor-pointer pointer-coarse:-m-3 pointer-coarse:p-3"><input ref={headBox} type="checkbox" aria-label="Tout sélectionner" className="size-4 accent-[var(--primary)] pointer-coarse:size-5" checked={allPicked} onChange={() => setSelected(allPicked ? new Set() : new Set(rows.map((r) => r.m.id)))} /></label>
                    </th>
                    <th className="w-12 py-2 pl-2"><span className="sr-only">Photo</span></th>
                    {sortHead('nom', 'Modèle')}
                    <th className="hidden px-3 py-2 font-medium lg:table-cell">Catégorie · collection</th>
                    <th className="px-3 py-2 text-right font-medium">Décl.</th>
                    {sortHead('prix', 'Prix public', 'text-right')}
                    {sortHead('stock', 'En stock', 'text-right')}
                    {sortHead('ventes', 'Vendues', 'pr-5 text-right')}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.m.id} className={cn('cursor-pointer hover:bg-muted/50', r.m.archived && 'text-muted-foreground', selected.has(r.m.id) && 'bg-primary-soft/40')} onClick={() => open(r.m.id)}>
                      <td className="py-1.5 pl-4" onClick={(e) => e.stopPropagation()}>
                        <label className="flex shrink-0 cursor-pointer pointer-coarse:-m-3 pointer-coarse:p-3"><input type="checkbox" aria-label={`Sélectionner ${r.m.name}`} className="size-4 accent-[var(--primary)] pointer-coarse:size-5" checked={selected.has(r.m.id)} onChange={() => toggle(r.m.id)} /></label>
                      </td>
                      <td className="py-1.5 pl-2"><Thumb id={r.m.photoBlobIds[0]} className="size-10" /></td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link href={`/modeles/fiche?id=${r.m.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{r.m.name}</Link>
                          <Pills r={r} online={sellsOnline} showcase={!siteOffer} />
                        </div>
                        <p className="text-[12.5px] text-muted-foreground lg:hidden">{nameOf(r.m.category)}{r.m.collection ? ` · ${r.m.collection}` : ''}</p>
                      </td>
                      <td className="hidden px-3 py-2 text-muted-foreground lg:table-cell">{nameOf(r.m.category)}{r.m.collection ? ` · ${r.m.collection}` : ''}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-muted-foreground">{r.variants || '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono tabular-nums">{priceText(r)}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <span className={cn('font-mono tabular-nums', r.stock ? 'font-medium' : 'text-muted-foreground')}>{r.stock}</span>
                        {r.away > 0 && <span className="block text-[12px] text-muted-foreground">dont {r.away} hors atelier</span>}
                      </td>
                      <td className="whitespace-nowrap py-2 pl-3 pr-5 text-right font-mono tabular-nums text-muted-foreground">{r.sold}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pied : total de la vue filtrée */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/30 px-4 py-2.5 text-[12.5px] text-muted-foreground sm:px-5">
              <span>{rows.length} modèle{rows.length > 1 ? 's' : ''}{filtered ? ' dans ce filtre' : ''}</span>
              <span>{totals.stock} pièce{totals.stock > 1 ? 's' : ''} en stock</span>
              {totals.value > 0 && <span>Valeur au prix public <span className="font-mono text-foreground">{money(totals.value)}</span></span>}
              {filtered && <button type="button" className="underline hover:text-foreground sm:ml-auto" onClick={clearFilters}>Effacer les filtres</button>}
            </div>
          </>
        )}
      </Card>
      <FileModelsDialog open={filing} onOpenChange={setFiling} ids={pickedRows.map((r) => r.m.id)} onDone={() => setSelected(new Set())} />
      <NewModelDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
