'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Plus, Shapes } from 'lucide-react';
import { useById, useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { CATEGORY_LABEL, MODEL_CATEGORIES, variantPricing } from '@/lib/domain/catalog';
import { modelPieceStats } from '@/lib/domain/pieces';
import { usePieceStates } from '@/features/pieces/piece-status';
import { useRememberList } from '@/components/ui/list-tools';
import { NewModelDialog } from '@/features/catalog/model-dialogs';
import { BlobImage } from '@/components/photo-picker';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { StatusPill } from '@/components/metal';
import { money } from '@/lib/utils';

export default function Page() {
  return <Suspense><ModelsPage /></Suspense>;
}

type View = 'actifs' | 'stock' | 'sans-stock' | 'prix' | 'etiquettes' | 'vitrine' | 'archives';
const SORTS = [
  ['nom', 'Nom'],
  ['stock', 'Stock décroissant'],
  ['ventes', 'Les plus vendus'],
  ['prix', 'Prix décroissant'],
  ['recents', 'Plus récents'],
] as const;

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
  const [sort, setSort] = useUrlParam<string>('tri', 'nom');
  const [creating, setCreating] = useState(false);
  useRememberList('/modeles');

  const collections = useMemo(() => [...new Set(models.filter((m) => !m.deletedAt).map((m) => m.collection).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'fr')), [models]);
  const stats = useMemo(() => modelPieceStats(pieces, states, movements.filter((m) => !m.deletedAt)), [pieces, states, movements]);

  // Une passe par modèle, indépendante des filtres et de la recherche.
  const base = useMemo(() => {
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
        text: [m.name, m.collection, CATEGORY_LABEL[m.category], ...vs.map((v) => `${v.label} ${v.sku ?? ''} ${v.finish ?? ''}`)].filter(Boolean).join(' '),
      };
    });
  }, [models, variants, materials, prices, w.pricing, stats]);

  const inView = (r: (typeof base)[number], v: string) => {
    if (v === 'archives') return !!r.m.archived;
    if (r.m.archived) return false;
    if (v === 'stock') return r.stock > 0;
    if (v === 'sans-stock') return r.stock === 0;
    if (v === 'prix') return r.alert > 0;
    if (v === 'etiquettes') return r.toLabel > 0;
    if (v === 'vitrine') return r.m.published;
    return true;
  };
  const scoped = useMemo(() => base.filter((r) => (!category || r.m.category === category) && (!collection || r.m.collection === collection)), [base, category, collection]);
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

  const totals = rows.reduce((t, r) => ({ stock: t.stock + r.stock, value: t.value + r.value }), { stock: 0, value: 0 });
  const chips = ([
    { value: 'actifs', label: 'Actifs' },
    { value: 'stock', label: 'Avec stock' },
    { value: 'sans-stock', label: 'Sans stock' },
    { value: 'prix', label: 'Prix à revoir', tone: 'warning' },
    { value: 'etiquettes', label: 'Étiquettes à imprimer', tone: 'warning', optional: true },
    { value: 'vitrine', label: 'En vitrine', optional: true },
    { value: 'archives', label: 'Archivés', optional: true },
  ] as const).map((c) => ({ ...c, count: count(c.value) })).filter((c) => !('optional' in c) || c.count > 0 || c.value === view);
  const anyModel = base.length > 0;
  const filtered = view !== 'actifs' || !!category || !!collection || !!q.trim();
  const clearFilters = () => { setQ(''); router.replace('/modeles', { scroll: false }); };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Modèles"
        description="Vos créations, leurs déclinaisons (taille, métal, finition) et leur prix."
        actions={<><DataMenu entity="catalog" /><Button onClick={() => setCreating(true)}><Plus /> Nouveau modèle</Button></>}
      />
      {anyModel && <FilterChips label="Vue des modèles" value={view} onChange={(v) => setView(v)} options={chips} />}
      {anyModel && (
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={q} onChange={setQ} placeholder="Nom, collection, déclinaison…" className="min-w-56 flex-1" />
          <NativeSelect aria-label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value)} className="w-full sm:w-44">
            <option value="">Toutes catégories</option>
            {MODEL_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
          {collections.length > 0 && (
            <NativeSelect aria-label="Collection" value={collection} onChange={(e) => setCollection(e.target.value)} className="w-full sm:w-44">
              <option value="">Toutes collections</option>
              {collections.map((c) => <option key={c} value={c}>{c}</option>)}
            </NativeSelect>
          )}
          <NativeSelect aria-label="Trier par" value={sort} onChange={(e) => setSort(e.target.value)} className="w-full sm:w-48">
            {SORTS.map(([v, l]) => <option key={v} value={v}>Tri : {l}</option>)}
          </NativeSelect>
        </div>
      )}
      {rows.length === 0 ? (
        <Card>
          {anyModel ? (
            <EmptyState
              icon={<Shapes />}
              title={q.trim() ? 'Aucun résultat' : view === 'prix' ? 'Aucun prix à revoir' : 'Rien dans ce filtre'}
              action={filtered && <Button variant="outline" onClick={clearFilters}>Effacer les filtres</Button>}
            />
          ) : (
            <EmptyState
              icon={<Shapes />}
              title="Aucun modèle pour l’instant"
              description="Créez un modèle, ses déclinaisons et sa nomenclature : le prix se calcule tout seul."
              action={<Button onClick={() => setCreating(true)}><Plus /> Créer mon premier modèle</Button>}
            />
          )}
        </Card>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-muted-foreground">
            <span>{rows.length} modèle{rows.length > 1 ? 's' : ''} · {totals.stock} pièce{totals.stock > 1 ? 's' : ''} en stock{totals.value > 0 && <> · <span className="font-mono">{money(totals.value)}</span> au prix public</>}</span>
            {filtered && <button type="button" className="underline hover:text-foreground" onClick={clearFilters}>Effacer les filtres</button>}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map(({ m, variants: n, stock, sold, away, toLabel, missing, min, max, alert }) => (
              <Link key={m.id} href={`/modeles/fiche?id=${m.id}`} className="flex gap-3 border bg-surface p-3 shadow-sheet transition-colors hover:border-foreground/30">
                <div className="size-20 shrink-0 overflow-hidden border bg-muted">
                  <BlobImage id={m.photoBlobIds[0]} thumb className="size-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{m.name}</p>
                  <p className="truncate text-[12.5px] text-muted-foreground">{CATEGORY_LABEL[m.category]}{m.collection ? ` · ${m.collection}` : ''}{n !== 1 ? ` · ${n} déclinaisons` : ''}</p>
                  <p className="mt-1 text-[12.5px]">
                    <span className={stock ? 'font-medium' : 'text-muted-foreground'}>{stock} en stock</span>
                    {away > 0 && <span className="text-muted-foreground"> (dont {away} hors atelier)</span>}
                    <span className="text-muted-foreground"> · {sold} vendue{sold > 1 ? 's' : ''}</span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {min > 0 && <span className="font-mono text-[13px] tabular-nums">{min === max ? money(min) : `${money(min)} – ${money(max)}`}</span>}
                    {n === 0 && <StatusPill tone="warning">Sans déclinaison</StatusPill>}
                    {alert > 0 && <StatusPill tone="warning"><AlertTriangle className="mr-1 size-3" />Prix à revoir</StatusPill>}
                    {toLabel > 0 && <StatusPill tone="warning">{toLabel} étiquette{toLabel > 1 ? 's' : ''}</StatusPill>}
                    {missing > 0 && <StatusPill tone="danger">{missing} manquante{missing > 1 ? 's' : ''}</StatusPill>}
                    {m.published && <StatusPill tone="primary">Vitrine</StatusPill>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
      <NewModelDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
