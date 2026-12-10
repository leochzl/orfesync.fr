'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardCheck, Package, Printer, ScanLine, Search, Store } from 'lucide-react';
import { useById, useTable } from '@/lib/hooks';
import { PIECE_STATUS_LABEL, type PieceDisplayStatus } from '@/lib/domain/pieces';
import { PieceStatusPill, useLocationNames, usePieceStates } from '@/features/pieces/piece-status';
import { BlobImage } from '@/components/photo-picker';
import { Grams, MetalBadge } from '@/components/metal';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, NativeSelect } from '@/components/ui/input';
import { money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Pieces /></Suspense>;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const STATUS_FILTERS: [string, string][] = [
  ['stock', 'En stock (partout)'],
  ['all', 'Toutes'],
  ...(['workshop', 'reserved', 'consigned', 'fair', 'client', 'assay', 'sold', 'missing', 'unknown'] as PieceDisplayStatus[]).map((s) => [s, PIECE_STATUS_LABEL[s]] as [string, string]),
];

/** Pièces & stock : chaque pièce ou série, son emplacement et son statut, calculés à partir du journal. */
function Pieces() {
  const router = useRouter();
  const params = useSearchParams();
  const pieces = useTable('pieces');
  const locations = useTable('locations');
  const models = useById('models');
  const states = usePieceStates();
  const locationNames = useLocationNames();
  const [q, setQ] = useState('');
  const status = params.get('statut') ?? 'stock';
  const location = params.get('emplacement') ?? '';
  const modelId = params.get('modele') ?? '';
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const setParam = (key: string, value: string) => {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    router.replace(`/pieces?${p.toString()}`);
    setSelected(new Set());
  };

  const rows = useMemo(() => {
    const nq = norm(q.trim());
    return pieces
      .filter((p) => !p.deletedAt)
      .map((p) => ({ p, s: states.get(p.id) }))
      .filter(({ s }) => (status === 'all' ? true : status === 'stock' ? !!s?.inStock : s?.status === status))
      .filter(({ s }) => !location || s?.locationId === location)
      .filter(({ p }) => !modelId || p.modelId === modelId)
      .filter(({ p }) => !nq || norm(`${p.ref} ${p.label}`).includes(nq))
      .sort((a, b) => b.p.createdAt.localeCompare(a.p.createdAt) || b.p.ref.localeCompare(a.p.ref));
  }, [pieces, states, q, status, location, modelId]);

  const totals = useMemo(() => rows.reduce((t, { p, s }) => ({ n: t.n + (s?.inStock ? s.qty : 0), value: t.value + (s?.inStock ? s.qty * p.pricePublicCents : 0) }), { n: 0, value: 0 }), [rows]);
  const modelOptions = useMemo(() => [...models.values()].filter((m) => !m.deletedAt).sort((a, b) => a.name.localeCompare(b.name, 'fr')), [models]);
  const locationOptions = useMemo(() => locations.filter((l) => !l.deletedAt && l.id !== 'outside').sort((a, b) => Number(b.id === 'workshop') - Number(a.id === 'workshop') || a.name.localeCompare(b.name, 'fr')), [locations]);
  const ids = [...selected].join(',');
  const toggle = (id: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allSelected = rows.length > 0 && rows.every(({ p }) => selected.has(p.id));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pièces & stock"
        description="Emplacement et statut se déduisent des mouvements : ils ne se saisissent pas."
        actions={
          <>
            <DataMenu entity="pieces" />
            <Button asChild variant="outline"><Link href={`/scanner?mode=inventaire${location ? `&emplacement=${location}` : ''}`}><ClipboardCheck /> Inventaire</Link></Button>
            <Button asChild variant="outline"><Link href="/scanner?mode=chercher"><ScanLine /> Scanner</Link></Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Référence ou modèle" className="pl-8" />
        </div>
        <NativeSelect value={status} onChange={(e) => setParam('statut', e.target.value === 'stock' ? '' : e.target.value)} className="w-48">
          {STATUS_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </NativeSelect>
        <NativeSelect value={location} onChange={(e) => setParam('emplacement', e.target.value)} className="w-48">
          <option value="">Tous emplacements</option>
          {locationOptions.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </NativeSelect>
        <NativeSelect value={modelId} onChange={(e) => setParam('modele', e.target.value)} className="w-48">
          <option value="">Tous modèles</option>
          {modelOptions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </NativeSelect>
      </div>

      {selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 border bg-surface px-3 py-2 shadow-sheet">
          <span className="mr-auto text-[13.5px] font-medium">{selected.size} sélectionnée{selected.size > 1 ? 's' : ''}</span>
          <Button asChild size="sm" variant="outline"><Link href={`/pieces/etiquettes?ids=${ids}`}><Printer /> Étiquettes</Link></Button>
          <Button asChild size="sm" variant="outline"><Link href={`/confies/depot?nouveau=1&pieces=${ids}`}><Store /> Mettre en dépôt</Link></Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Désélectionner</Button>
        </div>
      )}

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            icon={<Package />}
            title={pieces.length ? 'Aucune pièce ne correspond' : 'Aucune pièce pour l’instant'}
            description={pieces.length ? undefined : 'Les pièces naissent d’un lot de fabrication (y compris vos pièces déjà faites, sans sortie de matière).'}
            action={!pieces.length && <Button asChild><Link href="/fabrication/lot">Créer un lot</Link></Button>}
          />
        ) : (
          <>
            <div className="flex items-center gap-3 border-b px-4 py-2 text-[12.5px] text-muted-foreground">
              <input type="checkbox" aria-label="Tout sélectionner" className="size-4 accent-[var(--primary)]" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map(({ p }) => p.id)))} />
              <span className="flex-1">{rows.length} fiche{rows.length > 1 ? 's' : ''} · {totals.n} pièce{totals.n > 1 ? 's' : ''} en stock</span>
              <span className="font-mono">{money(totals.value)} au prix public</span>
            </div>
            <div className="divide-y">
              {rows.map(({ p, s }) => (
                <div key={p.id} className="flex items-center gap-3 px-4 py-2 hover:bg-muted/50">
                  <input type="checkbox" aria-label={`Sélectionner ${p.ref}`} className="size-4 accent-[var(--primary)]" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
                  <Link href={`/pieces/fiche?id=${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="size-11 shrink-0 overflow-hidden border bg-muted">
                      <BlobImage id={p.photoBlobIds[0] ?? (p.modelId ? models.get(p.modelId)?.photoBlobIds[0] : undefined)} thumb className="size-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[13px] font-medium">{p.ref}{p.seriesQty ? <span className="ml-1.5 font-sans text-[12px] font-normal text-muted-foreground">série · {s?.qty ?? 0}/{p.seriesQty}</span> : null}</p>
                      <p className="truncate text-[12.5px] text-muted-foreground">{p.label}{s?.locationId && s.inStock && s.locationId !== 'workshop' ? ` · ${locationNames.get(s.locationId) ?? ''}` : ''}</p>
                    </div>
                    <span className="hidden sm:inline"><MetalBadge metal={p.metal} fineness={p.fineness} /></span>
                    <Grams mg={p.realWeightMg} className="hidden w-16 text-right text-[12.5px] text-muted-foreground md:inline" />
                    <span className="w-20 text-right font-mono text-[13px] tabular-nums">{money(p.pricePublicCents)}</span>
                    {s && <PieceStatusPill status={s.status} className="hidden w-28 justify-center sm:inline-flex" />}
                  </Link>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
