'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowUpDown, Flame, Gem, Plus } from 'lucide-react';
import { hiddenModules } from '@/lib/domain/workshop';
import { fineWeightMg, formatGrams, isPrecious, METAL_LABEL, valueAtMarketCents, type Metal, type PreciousMetal } from '@orfesync/metals';
import { WORKSHOP, stockByLocation, stockKey, type StockLine } from '@orfesync/stock';
import type { Material } from '@orfesync/db-local';
import { useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { isDormant, lastMovementByMaterial } from '@/lib/domain/atelier-views';
import { useUrlParam } from '@/lib/url-state';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { MetalBadge, StatusPill } from '@/components/metal';
import { MaterialDialog } from '@/features/materials/material-dialog';
import { useRememberList, useSetUrlParams } from '@/components/ui/list-tools';
import { FORM_LABEL, KIND_LABEL, formatQty } from '@/features/materials/labels';
import { cn, fmtDate, money } from '@/lib/utils';

type Row = { m: Material; total: StockLine; workshop: StockLine; valueCents: number; fineMg: number; alert: boolean; negative: boolean; dormant: boolean; lastAt?: string; text: string };
type Quick = '' | 'racheter' | 'negatif' | 'dormant' | 'archivees';
type Sort = 'alerte' | 'nom' | 'stock' | 'valeur' | 'recent' | 'ancien';
const SORTS: [Sort, string][] = [['alerte', 'À traiter d’abord'], ['nom', 'Nom'], ['stock', 'Stock (le plus grand)'], ['valeur', 'Valeur au cours'], ['recent', 'Dernier mouvement récent'], ['ancien', 'Sans mouvement depuis longtemps']];
const KINDS = Object.keys(KIND_LABEL) as Material['kind'][];

export default function Page() {
  return <Suspense><MaterialsPage /></Suspense>;
}

/** Matières : stock calculé (tous emplacements), poids fin, valeur au cours, alertes de seuil, matières dormantes. */
function MaterialsPage() {
  const router = useRouter();
  const w = useWorkshop();
  useRememberList('/matieres');
  const materials = useTable('materials');
  const movements = useTable('movements');
  const { prices, byMetal } = useMetalPrices();
  const [kindParam] = useUrlParam<Material['kind']>('type', 'metal');
  const kind: Material['kind'] = KINDS.includes(kindParam) ? kindParam : 'metal';
  const [quick, setQuick] = useUrlParam<Quick>('filtre', '');
  const [metal, setMetal] = useUrlParam<Metal | ''>('metal', '');
  const [sortParam, setSort] = useUrlParam<Sort>('tri', 'alerte');
  const sort: Sort = SORTS.some(([k]) => k === sortParam) ? sortParam : 'alerte';
  const setParams = useSetUrlParams();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);

  // Une passe du journal pour tout l'écran (docs/13 §4) : stock par emplacement, dernier mouvement.
  const stock = useMemo(() => stockByLocation(movements), [movements]);
  const lastAt = useMemo(() => lastMovementByMaterial(movements), [movements]);
  const rows = useMemo<Row[]>(() => {
    const totals = new Map<string, StockLine>();
    for (const [key, line] of stock) {
      const id = key.split('::')[0]!;
      const t = totals.get(id) ?? { qty: 0, weightMg: 0 };
      totals.set(id, { qty: t.qty + line.qty, weightMg: t.weightMg + line.weightMg });
    }
    const now = new Date();
    return materials.map((m) => {
      const total = totals.get(m.id) ?? { qty: 0, weightMg: 0 };
      const workshop = stock.get(stockKey(m.id, WORKSHOP)) ?? { qty: 0, weightMg: 0 };
      const valueCents = m.kind === 'metal' && m.metal && m.fineness ? valueAtMarketCents({ metal: m.metal, fineness: m.fineness, weightMg: Math.max(0, total.weightMg) }, prices) : 0;
      const last = lastAt.get(m.id);
      return {
        m, total, workshop, valueCents, lastAt: last,
        fineMg: m.fineness ? fineWeightMg(Math.max(0, total.weightMg), m.fineness) : 0,
        alert: !m.archived && m.alertThreshold != null && workshop.qty <= m.alertThreshold,
        negative: workshop.qty < 0 || total.qty < 0,
        dormant: !m.archived && isDormant(last, total.qty, now),
        text: [m.name, m.dimensions, m.form && FORM_LABEL[m.form], m.metal && METAL_LABEL[m.metal], m.fineness].filter(Boolean).join(' '),
      };
    });
  }, [materials, stock, lastAt, prices]);

  const byKind = useMemo(() => {
    const out = new Map<Material['kind'], { count: number; alerts: number }>();
    for (const r of rows) {
      if (r.m.archived) continue;
      const t = out.get(r.m.kind) ?? { count: 0, alerts: 0 };
      t.count++;
      if (r.alert || r.negative) t.alerts++;
      out.set(r.m.kind, t);
    }
    return out;
  }, [rows]);

  const ofKind = useMemo(() => rows.filter((r) => r.m.kind === kind), [rows, kind]);
  const metalsPresent = useMemo(() => [...new Set(ofKind.map((r) => r.m.metal).filter(Boolean) as Metal[])], [ofKind]);
  const base = useMemo(() => ofKind.filter((r) => !metal || r.m.metal === metal), [ofKind, metal]);
  const counts = useMemo(() => {
    const live = base.filter((r) => !r.m.archived);
    return { all: live.length, racheter: live.filter((r) => r.alert).length, negatif: live.filter((r) => r.negative).length, dormant: live.filter((r) => r.dormant).length, archivees: base.length - live.length };
  }, [base]);

  const visible = useMemo(() => {
    const keep = (r: Row) => {
      if (quick === 'archivees') return !!r.m.archived;
      if (r.m.archived) return false;
      if (quick === 'racheter') return r.alert;
      if (quick === 'negatif') return r.negative;
      if (quick === 'dormant') return r.dormant;
      return true;
    };
    const byName = (a: Row, b: Row) => a.m.name.localeCompare(b.m.name, 'fr');
    const cmp: Record<Sort, (a: Row, b: Row) => number> = {
      alerte: (a, b) => Number(b.negative) - Number(a.negative) || Number(b.alert) - Number(a.alert) || byName(a, b),
      nom: byName,
      stock: (a, b) => b.total.qty - a.total.qty || byName(a, b),
      valeur: (a, b) => b.valueCents - a.valueCents || byName(a, b),
      recent: (a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '') || byName(a, b),
      ancien: (a, b) => (a.lastAt ?? '').localeCompare(b.lastAt ?? '') || byName(a, b),
    };
    return base.filter((r) => keep(r) && matches(r.text, q)).sort(cmp[sort]);
  }, [base, quick, q, sort]);

  const totals = useMemo(() => visible.reduce((t, r) => ({ weightMg: t.weightMg + Math.max(0, r.total.weightMg), fineMg: t.fineMg + r.fineMg, valueCents: t.valueCents + r.valueCents }), { weightMg: 0, fineMg: 0, valueCents: 0 }), [visible]);

  const byMetalTotals = useMemo(() => {
    const out = new Map<string, { fineMg: number; valueCents: number }>();
    for (const r of rows) {
      if (r.m.kind !== 'metal' || !isPrecious(r.m.metal) || !r.m.fineness || r.m.archived && r.total.qty === 0) continue;
      const t = out.get(r.m.metal) ?? { fineMg: 0, valueCents: 0 };
      t.fineMg += r.fineMg;
      t.valueCents += r.valueCents;
      out.set(r.m.metal, t);
    }
    return [...out.entries()];
  }, [rows]);

  const isMetal = kind === 'metal';
  const filtered = !!(quick || metal || q.trim());
  const clear = () => { setParams({ filtre: '', metal: '' }); setQ(''); };
  const open = (id: string) => router.push(`/matieres/fiche?id=${id}`);
  const lastCell = (r: Row) => r.lastAt ? <span className={cn(r.dormant && 'text-warning')} title={r.dormant ? 'En stock, sans mouvement depuis plus de 6 mois' : undefined}>{fmtDate(r.lastAt, 'd MMM yyyy')}</span> : <span className="text-muted-foreground">—</span>;
  const pills = (r: Row) => <>
    {r.negative && <StatusPill tone="danger"><AlertTriangle className="mr-1 size-3" />Stock négatif</StatusPill>}
    {r.alert && !r.negative && <StatusPill tone="danger" className="whitespace-nowrap"><AlertTriangle className="mr-1 size-3" />À racheter · seuil {formatQty(r.m.unit, r.m.alertThreshold!)}</StatusPill>}
    {r.m.archived && <StatusPill>Archivée</StatusPill>}
  </>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Matières"
        description="Le stock se calcule à partir du journal : achats, fontes, fabrication, inventaires."
        actions={<><DataMenu entity="materials" />{w.preciousMetals && !hiddenModules(w).has('fontes') && <Button asChild variant="outline"><Link href="/fontes"><Flame /> Fontes</Link></Button>}<Button onClick={() => setCreating(true)}><Plus /> Nouvelle matière</Button></>}
      />

      {byMetalTotals.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {byMetalTotals.map(([m, t]) => (
            <button key={m} type="button" onClick={() => setParams({ type: '', metal: metal === m ? '' : m })} aria-pressed={metal === m} className={cn('border bg-surface p-4 text-left shadow-sheet transition-colors hover:border-primary/40', metal === m && 'border-primary bg-primary-soft')}>
              <p className="text-[12.5px] text-muted-foreground">{METAL_LABEL[m as PreciousMetal]} fin en stock</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatGrams(t.fineMg)}</p>
              <p className="text-[12.5px] text-muted-foreground">
                {byMetal[m as PreciousMetal] ? <>Valeur au cours <span className="font-mono text-foreground">{money(t.valueCents)}</span></> : 'Cours inconnu : Réglages › Mes prix'}
              </p>
            </button>
          ))}
        </div>
      )}

      <Card>
        <div className="border-b px-3 pt-1 sm:px-5">
          <Tabs value={kind} onValueChange={(v) => setParams({ type: v === 'metal' ? '' : v, metal: '', filtre: '' })}>
            <TabsList className="border-b-0">
              {KINDS.map((k) => {
                const t = byKind.get(k);
                return (
                  <TabsTrigger key={k} value={k}>
                    {KIND_LABEL[k]} <span className="ml-1 text-muted-foreground">{t?.count ?? 0}</span>
                    {t?.alerts ? <span className="ml-1.5 font-semibold text-danger" title="À racheter ou stock négatif">· {t.alerts} à traiter</span> : null}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b p-3 sm:px-5">
          <SearchInput value={q} onChange={setQ} placeholder={isMetal ? 'Nom, titre, forme, dimensions…' : 'Rechercher une fourniture…'} className="w-full sm:w-64" />
          <FilterChips<Quick>
            label="Filtrer les matières"
            value={quick}
            onChange={(v) => setQuick(quick === v ? '' : v)}
            options={[
              { value: '', label: 'Toutes', count: counts.all },
              { value: 'racheter', label: 'À racheter', count: counts.racheter, tone: 'danger', title: 'Stock de l’atelier au seuil d’alerte ou dessous' },
              ...(counts.negatif ? [{ value: 'negatif' as const, label: 'Stock négatif', count: counts.negatif, tone: 'danger' as const, title: 'Un achat ou un stock de départ manque : faire un inventaire' }] : []),
              { value: 'dormant', label: 'Sans mouvement depuis 6 mois', count: counts.dormant, tone: 'warning', title: 'En stock, aucun achat, fonte ni fabrication depuis plus de 6 mois' },
              ...(counts.archivees ? [{ value: 'archivees' as const, label: 'Archivées', count: counts.archivees }] : []),
            ]}
          />
          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            {metalsPresent.length > 1 && (
              <NativeSelect aria-label="Métal" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={metal} onChange={(e) => setMetal(e.target.value as Metal | '')}>
                <option value="">Tous les métaux</option>
                {metalsPresent.map((x) => <option key={x} value={x}>{METAL_LABEL[x]}</option>)}
              </NativeSelect>
            )}
            <label className="ml-auto flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground sm:ml-0">
              <ArrowUpDown className="size-3.5" /><span className="sr-only">Trier par</span>
              <NativeSelect aria-label="Trier par" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.filter(([k]) => isMetal || k !== 'valeur').map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </NativeSelect>
            </label>
          </div>
        </div>

        {visible.length === 0 ? (
          ofKind.length === 0 ? (
            <EmptyState icon={<Gem />} title={`Aucune matière dans « ${KIND_LABEL[kind]} »`} description={isMetal ? 'Ajoutez vos métaux (Argent 925 en fil, Or 750 en plaque…) ou enregistrez un achat : la matière se crée au passage.' : 'Fermoirs, anneaux, pierres, pochettes : ajoutez ce que vous voulez suivre en stock et voir passer sous le seuil.'} action={<Button variant="outline" onClick={() => setCreating(true)}><Plus /> Nouvelle matière</Button>} />
          ) : (
            <EmptyState icon={<Gem />} title={q.trim() ? 'Aucun résultat' : 'Rien dans ce filtre'} description={quick === 'racheter' ? 'Aucune matière sous son seuil d’alerte.' : undefined} action={filtered ? <Button variant="outline" onClick={clear}>Effacer les filtres</Button> : undefined} />
          )
        ) : (
          <>
            {/* Téléphone : cartes */}
            <ul className="divide-y md:hidden">
              {visible.map((r) => (
                <li key={r.m.id}>
                  <Link href={`/matieres/fiche?id=${r.m.id}`} className="flex items-start gap-3 px-4 py-3 active:bg-muted/60">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 font-medium">{r.m.name}{isMetal && <MetalBadge metal={r.m.metal} fineness={r.m.fineness} />}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">{pills(r)}</div>
                      <p className="mt-1 text-[12.5px] text-muted-foreground">Dernier mouvement : {lastCell(r)}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={cn('font-mono tabular-nums', r.workshop.qty < 0 && 'text-danger')}>{formatQty(r.m.unit, r.workshop.qty)}</p>
                      {r.total.qty !== r.workshop.qty && <p className="font-mono text-[12px] tabular-nums text-muted-foreground">{formatQty(r.m.unit, r.total.qty)} en tout</p>}
                      {isMetal && r.valueCents > 0 && <p className="font-mono text-[12px] tabular-nums text-muted-foreground">{money(r.valueCents)}</p>}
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
                    <th className="px-5 py-2 font-medium">Matière</th>
                    {isMetal && <th className="hidden px-3 py-2 font-medium lg:table-cell">Forme</th>}
                    <th className="px-3 py-2 text-right font-medium">Atelier</th>
                    <th className="px-3 py-2 text-right font-medium">Tous emplacements</th>
                    {isMetal && <th className="px-3 py-2 text-right font-medium">Poids fin</th>}
                    {isMetal && <th className="px-3 py-2 text-right font-medium">Valeur au cours</th>}
                    <th className={cn('px-5 py-2 text-right font-medium', isMetal && 'hidden lg:table-cell')}>Dernier mouvement</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {visible.map((r) => (
                    <tr key={r.m.id} className="cursor-pointer hover:bg-muted/50" onClick={() => open(r.m.id)}>
                      <td className="px-5 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link href={`/matieres/fiche?id=${r.m.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{r.m.name}</Link>
                          {isMetal && <MetalBadge metal={r.m.metal} fineness={r.m.fineness} />}
                          {pills(r)}
                        </div>
                        {isMetal && <p className="mt-0.5 text-[12px] text-muted-foreground lg:hidden">Dernier mouvement : {lastCell(r)}</p>}
                      </td>
                      {isMetal && <td className="hidden px-3 py-2.5 text-muted-foreground lg:table-cell">{r.m.form ? FORM_LABEL[r.m.form] : '—'}{r.m.dimensions ? ` · ${r.m.dimensions}` : ''}</td>}
                      <td className={cn('whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums', (r.workshop.qty < 0 || r.alert) && 'text-danger')}>{formatQty(r.m.unit, r.workshop.qty)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-muted-foreground">{formatQty(r.m.unit, r.total.qty)}</td>
                      {isMetal && <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{r.m.fineness ? formatGrams(r.fineMg) : '—'}</td>}
                      {isMetal && <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{r.valueCents ? money(r.valueCents) : '—'}</td>}
                      <td className={cn('whitespace-nowrap px-5 py-2.5 text-right text-[12.5px]', isMetal && 'hidden lg:table-cell')}>{lastCell(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pied : total de la vue filtrée */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/30 px-4 py-2.5 text-[12.5px] text-muted-foreground sm:px-5">
              <span>{visible.length} matière{visible.length > 1 ? 's' : ''}{filtered ? ' dans ce filtre' : ''}</span>
              {isMetal && totals.weightMg > 0 && <span>Poids <span className="font-mono text-foreground">{formatGrams(totals.weightMg)}</span></span>}
              {isMetal && totals.fineMg > 0 && <span>Poids fin <span className="font-mono text-foreground">{formatGrams(totals.fineMg)}</span>{metal ? '' : ' (tous métaux)'}</span>}
              {isMetal && totals.valueCents > 0 && <span>Valeur au cours <span className="font-mono text-foreground">{money(totals.valueCents)}</span></span>}
            </div>
          </>
        )}
      </Card>
      <p className="text-[12.5px] text-muted-foreground">La matière confiée par les clientes n’est pas comptée ici : elle reste visible sur chaque fiche.</p>
      <MaterialDialog open={creating} onOpenChange={setCreating} defaults={{ kind, ...(kind === 'metal' ? {} : { unit: 'piece', metal: undefined, fineness: undefined, form: undefined }) }} onSaved={(id) => router.push(`/matieres/fiche?id=${id}`)} />
    </div>
  );
}
