'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Search, Shapes } from 'lucide-react';
import { useById, useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { CATEGORY_LABEL, MODEL_CATEGORIES, variantPricing } from '@/lib/domain/catalog';
import { usePieceStates } from '@/features/pieces/piece-status';
import { NewModelDialog } from '@/features/catalog/model-dialogs';
import { BlobImage } from '@/components/photo-picker';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Input, NativeSelect } from '@/components/ui/input';
import { StatusPill } from '@/components/metal';
import { money } from '@/lib/utils';

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export default function ModelsPage() {
  const w = useWorkshop();
  const models = useTable('models');
  const variants = useTable('variants');
  const pieces = useTable('pieces');
  const materials = useById('materials');
  const states = usePieceStates();
  const { prices } = useMetalPrices();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [collection, setCollection] = useState('');
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);

  const collections = useMemo(() => [...new Set(models.map((m) => m.collection).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'fr')), [models]);

  const rows = useMemo(() => {
    const byModel = new Map<string, typeof variants>();
    for (const v of variants) if (!v.deletedAt && !v.archived) (byModel.get(v.modelId) ?? byModel.set(v.modelId, []).get(v.modelId)!).push(v);
    const stock = new Map<string, number>();
    for (const p of pieces) {
      const s = states.get(p.id);
      if (p.modelId && s?.inStock) stock.set(p.modelId, (stock.get(p.modelId) ?? 0) + s.qty);
    }
    const nq = norm(q.trim());
    return models
      .filter((m) => !m.deletedAt && !!m.archived === archived)
      .filter((m) => !category || m.category === category)
      .filter((m) => !collection || m.collection === collection)
      .filter((m) => !nq || norm(`${m.name} ${m.collection ?? ''}`).includes(nq))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((m) => {
        const vs = byModel.get(m.id) ?? [];
        const publics = vs.map((v) => v.pricePublicCents).filter((c) => c > 0);
        const alert = vs.some((v) => variantPricing(m, v, materials, prices, w.pricing).alert);
        return { m, variants: vs.length, stock: stock.get(m.id) ?? 0, min: publics.length ? Math.min(...publics) : 0, max: publics.length ? Math.max(...publics) : 0, alert };
      });
  }, [models, variants, pieces, states, q, category, collection, archived, materials, prices, w.pricing]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Modèles"
        description="Vos créations, leurs déclinaisons (taille, métal, finition) et leur prix."
        actions={<><DataMenu entity="catalog" /><Button onClick={() => setCreating(true)}><Plus /> Nouveau modèle</Button></>}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un modèle" className="pl-8" />
        </div>
        <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)} className="w-48">
          <option value="">Toutes catégories</option>
          {MODEL_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </NativeSelect>
        {collections.length > 0 && (
          <NativeSelect value={collection} onChange={(e) => setCollection(e.target.value)} className="w-48">
            <option value="">Toutes collections</option>
            {collections.map((c) => <option key={c} value={c}>{c}</option>)}
          </NativeSelect>
        )}
        <Checkbox checked={archived} onChange={(e) => setArchived(e.target.checked)} label="Archivés" />
      </div>
      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Shapes />}
            title={models.length ? 'Aucun modèle ne correspond' : 'Aucun modèle pour l’instant'}
            description={models.length ? undefined : 'Créez un modèle, ses déclinaisons et sa nomenclature : le prix se calcule tout seul.'}
            action={!models.length && <Button onClick={() => setCreating(true)}><Plus /> Créer mon premier modèle</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ m, variants: n, stock, min, max, alert }) => (
            <Link key={m.id} href={`/modeles/fiche?id=${m.id}`} className="flex gap-3 border bg-surface p-3 shadow-sheet transition-colors hover:border-foreground/30">
              <div className="size-20 shrink-0 overflow-hidden border bg-muted">
                <BlobImage id={m.photoBlobIds[0]} thumb className="size-full object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.name}</p>
                <p className="truncate text-[12.5px] text-muted-foreground">{CATEGORY_LABEL[m.category]}{m.collection ? ` · ${m.collection}` : ''}</p>
                <p className="mt-1 text-[12.5px] text-muted-foreground">{n} déclinaison{n > 1 ? 's' : ''} · {stock} en stock</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {min > 0 && <span className="font-mono text-[13px] tabular-nums">{min === max ? money(min) : `${money(min)} – ${money(max)}`}</span>}
                  {alert && <StatusPill tone="warning"><AlertTriangle className="mr-1 size-3" />Prix à revoir</StatusPill>}
                  {m.published && <StatusPill tone="primary">Vitrine</StatusPill>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
      <NewModelDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
