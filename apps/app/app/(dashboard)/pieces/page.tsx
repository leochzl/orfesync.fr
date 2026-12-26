'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardCheck, Package, Printer, ScanLine, Store, Trash2 } from 'lucide-react';
import { formatGrams, isPrecious, METAL_LABEL, type Metal } from '@orfesync/metals';
import { useById, useTable, useWorkshop } from '@/lib/hooks';
import { PIECE_SORTS, PIECE_TODO_LABEL, daysSince, pieceInFilter, pieceTodos, sortPieceRows, type PieceFilter } from '@/lib/domain/pieces';
import { PieceStatusPill, useLocationNames, usePieceStates } from '@/features/pieces/piece-status';
import { deleteCatalog } from '@/features/catalog/delete-actions';
import { FiltersButton, usePhoneFilters, useRememberList } from '@/components/ui/list-tools';
import { BlobImage } from '@/components/photo-picker';
import { Grams, MetalBadge } from '@/components/metal';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips, type FilterChipOption } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { cn, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Pieces /></Suspense>;
}

/**
 * Vues en pastilles (`?statut=`, valeurs inchangées : liens depuis Ma journée, le modèle, l'inventaire).
 * `optional` : affichée seulement si elle contient des pièces ou si elle est choisie.
 */
const VIEWS: { value: PieceFilter; label: string; tone?: FilterChipOption<string>['tone']; optional?: boolean }[] = [
  { value: 'stock', label: 'En stock' },
  { value: 'workshop', label: 'À l’atelier' },
  { value: 'reserved', label: 'Réservées' },
  { value: 'consigned', label: 'En dépôt' },
  { value: 'fair', label: 'Au salon', optional: true },
  { value: 'client', label: 'Chez la cliente', optional: true },
  { value: 'assay', label: 'À la garantie', optional: true },
  { value: 'etiquettes', label: 'Étiquettes à imprimer', tone: 'warning' },
  { value: 'missing', label: 'Manquantes', tone: 'danger', optional: true },
  { value: 'sold', label: 'Vendues' },
  { value: 'unknown', label: 'Sorties du stock', optional: true },
  { value: 'all', label: 'Toutes' },
];
/** Statuts dont la durée sur place compte (dépôt, salon, chez la cliente, garantie). */
const AWAY = new Set(['consigned', 'fair', 'client', 'assay']);

/** Pièces & stock : chaque pièce ou série, son emplacement et son statut, calculés à partir du journal. */
function Pieces() {
  const router = useRouter();
  const w = useWorkshop();
  const pieces = useTable('pieces');
  const locations = useTable('locations');
  const models = useById('models');
  const clients = useById('clients');
  const states = usePieceStates();
  const locationNames = useLocationNames();
  const [q, setQ] = useState('');
  const [status, setStatus] = useUrlParam<string>('statut', 'stock');
  const [location, setLocation] = useUrlParam<string>('emplacement', '');
  const [modelId, setModelId] = useUrlParam<string>('modele', '');
  const [metal, setMetal] = useUrlParam<string>('metal', '');
  const phoneFilters = usePhoneFilters([location, modelId, metal].filter(Boolean).length);
  const [sort, setSort] = useUrlParam<string>('tri', 'recentes');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useRememberList('/pieces');
  useEffect(() => setSelected(new Set()), [status, location, modelId, metal]);

  // Une passe, indépendante des filtres et de la recherche (docs/13_ERGONOMIE.md §4).
  const base = useMemo(() => pieces.filter((p) => !p.deletedAt).map((p) => {
    const s = states.get(p.id);
    const model = p.modelId ? models.get(p.modelId) : undefined;
    const reservedFor = p.reservedAt && p.reservedFor ? clients.get(p.reservedFor) : undefined;
    const reservedName = reservedFor ? [reservedFor.firstName, reservedFor.name].filter(Boolean).join(' ') : '';
    return {
      p, s, reservedName,
      todos: pieceTodos(p, s, { weighable: w.preciousMetals && isPrecious(p.metal) }).filter((t) => t !== 'missing'),
      text: [p.ref, p.label, model?.name, model?.collection, s?.locationId ? locationNames.get(s.locationId) : '', reservedName, p.reservedNote].filter(Boolean).join(' '),
    };
  }), [pieces, states, models, clients, locationNames, w.preciousMetals]);

  // Filtres secondaires (emplacement, modèle, métal) : servent aussi aux compteurs des pastilles.
  const scoped = useMemo(() => base.filter(({ p, s }) =>
    (!location || s?.locationId === location) && (!modelId || p.modelId === modelId) && (!metal || p.metal === metal)), [base, location, modelId, metal]);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const { p, s } of scoped) for (const v of VIEWS) if (pieceInFilter(v.value, p, s)) c.set(v.value, (c.get(v.value) ?? 0) + 1);
    return c;
  }, [scoped]);
  const rows = useMemo(() => sortPieceRows(scoped.filter(({ p, s, text }) => pieceInFilter(status, p, s) && matches(text, q)), sort), [scoped, status, q, sort]);

  const totals = useMemo(() => rows.reduce((t, { p, s }) => {
    if (!s?.inStock) return t;
    return { n: t.n + s.qty, value: t.value + s.qty * p.pricePublicCents, mg: t.mg + (p.realWeightMg ?? 0) * s.qty };
  }, { n: 0, value: 0, mg: 0 }), [rows]);
  const modelOptions = useMemo(() => [...models.values()].filter((m) => !m.deletedAt).sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.name.localeCompare(b.name, 'fr')), [models]);
  const locationOptions = useMemo(() => locations.filter((l) => !l.deletedAt && l.id !== 'outside').sort((a, b) => Number(b.id === 'workshop') - Number(a.id === 'workshop') || a.name.localeCompare(b.name, 'fr')), [locations]);
  const metalOptions = useMemo(() => [...new Set(pieces.filter((p) => !p.deletedAt && p.metal).map((p) => p.metal as Metal))], [pieces]);
  const chips = VIEWS.filter((v) => !v.optional || (counts.get(v.value) ?? 0) > 0 || v.value === status)
    .map((v) => ({ value: v.value, label: v.label, count: counts.get(v.value) ?? 0, tone: v.tone }));
  // Valeur de statut inconnue (ancien lien) : on l'affiche quand même pour pouvoir en sortir.
  if (!chips.some((c) => c.value === status)) chips.push({ value: status as PieceFilter, label: status, count: rows.length, tone: undefined });

  const filtered = status !== 'stock' || !!location || !!modelId || !!metal || !!q.trim();
  const clearFilters = () => { setQ(''); router.replace('/pieces', { scroll: false }); };
  const ids = [...selected].join(',');
  const bulkLabelsHref = `/pieces/etiquettes${location || modelId ? `?${new URLSearchParams({ ...(location && { emplacement: location }), ...(modelId && { modele: modelId }) }).toString()}` : ''}`;
  const toggle = (id: string) => setSelected((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allSelected = rows.length > 0 && rows.every(({ p }) => selected.has(p.id));
  const selectedInStock = [...selected].every((id) => states.get(id)?.inStock);

  return (
    <div className="space-y-4">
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

      <FilterChips label="Statut des pièces" value={status} onChange={(v) => setStatus(v)} options={chips} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:min-w-56 sm:flex-1">
          <SearchInput value={q} onChange={setQ} placeholder="Référence, modèle, cliente…" className="min-w-0 flex-1" />
          <FiltersButton {...phoneFilters} />
        </div>
        <div className={cn('grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap', phoneFilters.hiddenClass)}>
        <NativeSelect aria-label="Emplacement" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full sm:w-44">
          <option value="">Tous emplacements</option>
          {locationOptions.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </NativeSelect>
        <NativeSelect aria-label="Modèle" value={modelId} onChange={(e) => setModelId(e.target.value)} className="w-full sm:w-44">
          <option value="">Tous modèles</option>
          {modelOptions.map((m) => <option key={m.id} value={m.id}>{m.name}{m.archived ? ' (archivé)' : ''}</option>)}
        </NativeSelect>
        {metalOptions.length > 1 && (
          <NativeSelect aria-label="Métal" value={metal} onChange={(e) => setMetal(e.target.value)} className="w-full sm:w-36">
            <option value="">Tous métaux</option>
            {metalOptions.map((m) => <option key={m} value={m}>{METAL_LABEL[m]}</option>)}
          </NativeSelect>
        )}
        <NativeSelect aria-label="Trier par" value={sort} onChange={(e) => setSort(e.target.value)} className="w-full sm:w-48">
          {PIECE_SORTS.map(([v, l]) => <option key={v} value={v}>Tri : {l}</option>)}
        </NativeSelect>
        </div>
      </div>

      {status === 'etiquettes' && selected.size === 0 && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border border-warning/40 bg-warning-soft px-3 py-2 text-[13.5px]">
          <span className="mr-auto">{rows.length} pièce{rows.length > 1 ? 's' : ''} en stock sans étiquette ou dont le prix a changé depuis l’étiquette.</span>
          <Button asChild size="sm"><Link href={bulkLabelsHref}><Printer /> Tout imprimer ({rows.length})</Link></Button>
        </div>
      )}

      {selected.size > 0 && (
        <div className="sticky -top-5 z-10 flex flex-wrap items-center gap-2 border bg-surface px-3 py-2 shadow-sheet sm:-top-6 lg:-top-8">
          <span className="mr-auto text-[13.5px] font-medium">{selected.size} sélectionnée{selected.size > 1 ? 's' : ''}</span>
          <Button asChild size="sm" variant="outline"><Link href={`/pieces/etiquettes?ids=${ids}`}><Printer /> Étiquettes</Link></Button>
          {selectedInStock && <Button asChild size="sm" variant="outline"><Link href={`/confies/depot?nouveau=1&pieces=${ids}`}><Store /> Mettre en dépôt</Link></Button>}
          <Button size="sm" variant="outline" className="text-danger" onClick={async () => { if (await deleteCatalog({ pieceIds: [...selected] }, selected.size === 1 ? pieces.find((p) => selected.has(p.id))?.ref : undefined)) setSelected(new Set()); }}><Trash2 /> Supprimer</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Désélectionner</Button>
        </div>
      )}

      <Card>
        {rows.length === 0 ? (
          !pieces.some((p) => !p.deletedAt) ? (
            <EmptyState
              icon={<Package />}
              title="Aucune pièce pour l’instant"
              description="Les pièces naissent d’un lot de fabrication (y compris vos pièces déjà faites, sans sortie de matière)."
              action={<Button asChild><Link href="/fabrication/lot">Créer un lot</Link></Button>}
            />
          ) : (
            <EmptyState
              icon={<Package />}
              title={q.trim() ? 'Aucun résultat' : status === 'etiquettes' ? 'Toutes les étiquettes sont imprimées' : status === 'missing' ? 'Aucune pièce manquante' : 'Rien dans ce filtre'}
              action={filtered && <Button variant="outline" onClick={clearFilters}>Effacer les filtres</Button>}
            />
          )
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-[12.5px] text-muted-foreground">
              <label className="flex shrink-0 cursor-pointer pointer-coarse:-m-3 pointer-coarse:p-3"><input type="checkbox" aria-label="Tout sélectionner" className="size-4 accent-[var(--primary)] pointer-coarse:size-5" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map(({ p }) => p.id)))} /></label>
              <span className="min-w-[min(100%,12rem)] flex-1">
                {rows.length} fiche{rows.length > 1 ? 's' : ''}
                {totals.n > 0 && <> · {totals.n} pièce{totals.n > 1 ? 's' : ''} en stock</>}
                {totals.mg > 0 && <> · <span className="font-mono">{formatGrams(totals.mg)}</span></>}
                {filtered && <> · <button type="button" className="underline hover:text-foreground" onClick={clearFilters}>Effacer les filtres</button></>}
              </span>
              {totals.value > 0 && <span className="font-mono">{money(totals.value)} au prix public</span>}
            </div>
            <div className="divide-y">
              {rows.map(({ p, s, todos, reservedName }) => {
                const away = s?.inStock && AWAY.has(s.status) ? daysSince(s.last?.at) : undefined;
                const where = s?.inStock && s.locationId && s.locationId !== 'workshop' ? locationNames.get(s.locationId) : undefined;
                return (
                  <div key={p.id} className={cn('flex items-center gap-3 px-4 py-2 hover:bg-muted/50', selected.has(p.id) && 'bg-primary-soft/40')}>
                    <label className="flex shrink-0 cursor-pointer pointer-coarse:-m-3 pointer-coarse:p-3"><input type="checkbox" aria-label={`Sélectionner ${p.ref}`} className="size-4 accent-[var(--primary)] pointer-coarse:size-5" checked={selected.has(p.id)} onChange={() => toggle(p.id)} /></label>
                    <Link href={`/pieces/fiche?id=${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="size-11 shrink-0 overflow-hidden border bg-muted">
                        <BlobImage id={p.photoBlobIds[0] ?? (p.modelId ? models.get(p.modelId)?.photoBlobIds[0] : undefined)} thumb className="size-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[13px] font-medium">{p.ref}{p.seriesQty ? <span className="ml-1.5 font-sans text-[12px] font-normal text-muted-foreground">série · {s?.qty ?? 0}/{p.seriesQty}</span> : null}</p>
                        <p className="truncate text-[12.5px] text-muted-foreground">
                          {p.label}
                          {where ? ` · ${where}` : ''}
                          {away !== undefined ? ` depuis ${away} j` : ''}
                          {s?.status === 'reserved' && reservedName ? ` · pour ${reservedName}` : ''}
                        </p>
                        {todos.length > 0 && (
                          <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] text-warning">
                            {todos.map((t) => <span key={t}>{PIECE_TODO_LABEL[t]}</span>)}
                          </p>
                        )}
                      </div>
                      <span className="hidden sm:inline"><MetalBadge metal={p.metal} fineness={p.fineness} /></span>
                      <Grams mg={p.realWeightMg} className="hidden w-16 text-right text-[12.5px] text-muted-foreground md:inline" />
                      <span className={cn('shrink-0 whitespace-nowrap text-right font-mono text-[13px] tabular-nums sm:w-20', !p.pricePublicCents && 'text-muted-foreground')}>{p.pricePublicCents ? money(p.pricePublicCents) : '—'}</span>
                      {s && <PieceStatusPill status={s.status} className="hidden w-28 justify-center sm:inline-flex" />}
                    </Link>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
