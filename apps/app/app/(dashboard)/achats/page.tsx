'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpDown, Camera, Plus, ShoppingBag, Truck } from 'lucide-react';
import { fineWeightMg, formatGrams, isPrecious, METAL_LABEL, type PreciousMetal } from '@orfesync/metals';
import type { Purchase } from '@orfesync/db-local';
import { useById, useTable } from '@/lib/hooks';
import { PURCHASE_KIND_LABEL, PURCHASE_TYPE_PARAM } from '@/lib/domain/purchases';
import { PERIOD_KEYS, PERIOD_LABEL, inPeriod, periodRange, purchaseMissing, purchaseWeightMg, type PeriodKey } from '@/lib/domain/atelier-views';
import { useUrlParam } from '@/lib/url-state';
import { DataMenu } from '@/features/import/data-menu';
import { useRememberList, useSetUrlParams } from '@/components/ui/list-tools';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { MetalBadge, StatusPill } from '@/components/metal';
import { cn, fmtDate, money } from '@/lib/utils';

/** `?type=` reprend les valeurs de `/achats/nouveau?type=` (particulier, fournisseur, cliente). */
type TypeParam = '' | 'particulier' | 'fournisseur' | 'cliente';
const TYPE_PARAMS: Exclude<TypeParam, ''>[] = ['particulier', 'fournisseur', 'cliente'];
type Quick = '' | 'photos' | 'annules';
type Sort = 'recent' | 'ancien' | 'montant' | 'poids';
const SORTS: [Sort, string][] = [['recent', 'Plus récents'], ['ancien', 'Plus anciens'], ['montant', 'Montant'], ['poids', 'Poids']];

type Row = { p: Purchase; name: string; weightMg: number; missing: boolean; metals: { metal: Purchase['lines'][number]['metal']; fineness?: number }[]; text: string };

export default function Page() {
  return <Suspense><PurchasesPage /></Suspense>;
}

/** Achats & récupérations : fournisseurs, particuliers, matière des clientes. */
function PurchasesPage() {
  const router = useRouter();
  useRememberList('/achats');
  const purchases = useTable('purchases');
  const counterparties = useById('counterparties');
  const [typeParam, setType] = useUrlParam<TypeParam>('type', '');
  const type: TypeParam = TYPE_PARAMS.includes(typeParam as never) ? typeParam : '';
  const [quick, setQuick] = useUrlParam<Quick>('filtre', '');
  const [period, setPeriod] = useUrlParam<PeriodKey>('periode', 'tout');
  const [cpFilter, setCp] = useUrlParam<string>('contrepartie', '');
  const [sortParam, setSort] = useUrlParam<Sort>('tri', 'recent');
  const sort: Sort = SORTS.some(([k]) => k === sortParam) ? sortParam : 'recent';
  const setParams = useSetUrlParams();
  const [q, setQ] = useState('');

  // Une passe pour toute la liste (docs/13 §4), indépendante des filtres.
  const all = useMemo<Row[]>(() => purchases.map((p) => {
    const c = counterparties.get(p.counterpartyId);
    const name = c ? [c.firstName, c.name].filter(Boolean).join(' ') : '—';
    const metals = [...new Map(p.lines.filter((l) => l.metal).map((l) => [`${l.metal}-${l.fineness}`, { metal: l.metal, fineness: l.fineness }])).values()];
    return { p, name, metals, weightMg: purchaseWeightMg(p), missing: purchaseMissing(p) !== null, text: [p.number, name, p.supplierRef, p.note, ...p.lines.map((l) => `${l.designation} ${l.hallmarks ?? ''}`)].filter(Boolean).join(' ') };
  }), [purchases, counterparties]);

  // Période et contrepartie d'abord : les compteurs des pastilles suivent ces deux filtres.
  const scoped = useMemo(() => {
    const r = periodRange(period);
    return all.filter((x) => inPeriod(x.p.at, r) && (!cpFilter || x.p.counterpartyId === cpFilter));
  }, [all, period, cpFilter]);
  const ofType = useMemo(() => (type ? scoped.filter((x) => x.p.kind === PURCHASE_TYPE_PARAM[type]) : scoped), [scoped, type]);
  const typeCounts = useMemo(() => {
    const c: Record<Purchase['kind'], number> = { individual: 0, supplier: 0, client_material: 0 };
    for (const x of scoped) c[x.p.kind]++;
    return c;
  }, [scoped]);
  const quickCounts = useMemo(() => ({ photos: ofType.filter((x) => x.missing).length, annules: ofType.filter((x) => x.p.cancelledAt).length }), [ofType]);

  const rows = useMemo(() => {
    const cmp: Record<Sort, (a: Row, b: Row) => number> = {
      recent: (a, b) => b.p.at.localeCompare(a.p.at),
      ancien: (a, b) => a.p.at.localeCompare(b.p.at),
      montant: (a, b) => b.p.totalCents - a.p.totalCents || b.p.at.localeCompare(a.p.at),
      poids: (a, b) => b.weightMg - a.weightMg || b.p.at.localeCompare(a.p.at),
    };
    return ofType
      .filter((x) => (quick === 'photos' ? x.missing : quick === 'annules' ? !!x.p.cancelledAt : true) && matches(x.text, q))
      .sort(cmp[sort]);
  }, [ofType, quick, q, sort]);

  // Totaux de la vue filtrée, hors achats annulés.
  const totals = useMemo(() => {
    let paidCents = 0, weightMg = 0, count = 0;
    const fine = new Map<PreciousMetal, number>();
    for (const { p } of rows) {
      if (p.cancelledAt) continue;
      count++;
      if (p.kind !== 'client_material') paidCents += p.totalCents;
      for (const l of p.lines) {
        weightMg += l.weightMg ?? 0;
        if (isPrecious(l.metal) && l.fineness && l.weightMg) fine.set(l.metal, (fine.get(l.metal) ?? 0) + fineWeightMg(l.weightMg, l.fineness));
      }
    }
    return { paidCents, weightMg, count, fine: [...fine] };
  }, [rows]);

  const cpOptions = useMemo(() => {
    const n = new Map<string, number>();
    for (const x of (type ? all.filter((y) => y.p.kind === PURCHASE_TYPE_PARAM[type]) : all)) n.set(x.p.counterpartyId, (n.get(x.p.counterpartyId) ?? 0) + 1);
    if (cpFilter && !n.has(cpFilter)) n.set(cpFilter, 0);
    return [...n.keys()].map((id) => { const c = counterparties.get(id); return { id, label: c ? [c.firstName, c.name].filter(Boolean).join(' ') : 'Inconnu' }; }).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }, [all, type, cpFilter, counterparties]);

  const filtered = !!(type || quick || period !== 'tout' || cpFilter || q.trim());
  const clear = () => { setParams({ type: '', filtre: '', periode: '', contrepartie: '' }); setQ(''); };
  const newHref = `/achats/nouveau?type=${type || 'particulier'}`;
  const amount = (p: Purchase) => (p.kind === 'client_material' ? '—' : money(p.totalCents));
  const flags = (x: Row) => <>
    {x.p.cancelledAt && <StatusPill tone="danger">Annulé</StatusPill>}
    {x.missing && <StatusPill tone="warning"><Camera className="mr-1 size-3" />Sans photo</StatusPill>}
  </>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Achats & récupérations"
        description="Chaque achat entre en stock et, pour l’or, l’argent, le platine et le palladium, au livre de police."
        actions={<>
          <DataMenu entity="suppliers" />
          <Button asChild variant="ghost"><Link href="/fournisseurs"><Truck /> Fournisseurs</Link></Button>
          <Button asChild><Link href="/achats/nouveau?type=particulier"><Plus /> Achat à un particulier</Link></Button>
          <Button asChild variant="outline"><Link href="/achats/nouveau?type=fournisseur">Fournisseur</Link></Button>
          <Button asChild variant="outline"><Link href="/achats/nouveau?type=cliente">Matière cliente</Link></Button>
        </>}
      />
      <Card>
        <div className="space-y-2 border-b p-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={q} onChange={setQ} placeholder="Nom, numéro, objet, poinçon…" className="w-full sm:w-64" />
            <FilterChips<TypeParam>
              label="Type d’achat"
              value={type}
              onChange={setType}
              options={[
                { value: '', label: 'Tous', count: scoped.length },
                { value: 'particulier', label: PURCHASE_KIND_LABEL.individual, count: typeCounts.individual },
                { value: 'fournisseur', label: PURCHASE_KIND_LABEL.supplier, count: typeCounts.supplier },
                { value: 'cliente', label: PURCHASE_KIND_LABEL.client_material, count: typeCounts.client_material },
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(quickCounts.photos > 0 || quickCounts.annules > 0 || quick) && (
              <FilterChips<Quick>
                label="À vérifier"
                value={quick}
                onChange={(v) => setQuick(quick === v ? '' : v)}
                options={[
                  { value: 'photos', label: 'Sans photo des objets', count: quickCounts.photos, tone: 'warning', title: 'Métal précieux acheté ou reçu sans photo : ajoutez-la depuis la fiche' },
                  { value: 'annules', label: 'Annulés', count: quickCounts.annules },
                ]}
              />
            )}
            <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
              <NativeSelect aria-label="Période" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={period} onChange={(e) => setPeriod(e.target.value as PeriodKey)}>
                {PERIOD_KEYS.map((k) => <option key={k} value={k}>{PERIOD_LABEL[k]}</option>)}
              </NativeSelect>
              {cpOptions.length > 1 && (
                <NativeSelect aria-label="Contrepartie" searchable className="h-9 w-auto max-w-56 text-[13px] pointer-coarse:h-11" value={cpFilter} onChange={(e) => setCp(e.target.value)}>
                  <option value="">{type === 'fournisseur' ? 'Tous les fournisseurs' : type === 'cliente' ? 'Toutes les clientes' : type === 'particulier' ? 'Tous les vendeurs' : 'Toutes les contreparties'}</option>
                  {cpOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </NativeSelect>
              )}
              <label className="ml-auto flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground sm:ml-0">
                <ArrowUpDown className="size-3.5" /><span className="sr-only">Trier par</span>
                <NativeSelect aria-label="Trier par" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </NativeSelect>
              </label>
            </div>
          </div>
        </div>
        {rows.length === 0 ? (
          purchases.length === 0 ? (
            <EmptyState icon={<ShoppingBag />} title="Aucun achat" description="Un achat de vieux bijoux à un particulier se saisit au téléphone, en une page : identité, pesée, paiement, signature. Le reçu et le livre de police suivent." action={<Button asChild variant="outline"><Link href={newHref}><Plus /> Premier achat</Link></Button>} />
          ) : (
            <EmptyState icon={<ShoppingBag />} title={q.trim() ? 'Aucun résultat' : 'Rien dans ce filtre'} action={filtered ? <Button variant="outline" onClick={clear}>Effacer les filtres</Button> : undefined} />
          )
        ) : (
          <>
            {/* Téléphone : cartes */}
            <ul className="divide-y md:hidden">
              {rows.map((x) => (
                <li key={x.p.id}>
                  <Link href={`/achats/fiche?id=${x.p.id}`} className={cn('flex items-start gap-3 px-4 py-3 active:bg-muted/60', x.p.cancelledAt && 'text-muted-foreground')}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{x.name}</p>
                      <p className="text-[12.5px] text-muted-foreground">{fmtDate(x.p.at, 'd MMM yyyy')} · {PURCHASE_KIND_LABEL[x.p.kind]} · <span className="font-mono">{x.p.number}</span></p>
                      <div className="mt-1 flex flex-wrap gap-1">{x.metals.map((l) => <MetalBadge key={`${l.metal}-${l.fineness}`} metal={l.metal} fineness={l.fineness} />)}{flags(x)}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className={cn(x.p.cancelledAt && 'line-through')}>{amount(x.p)}</p>
                      {x.weightMg > 0 && <p className="text-[12px] text-muted-foreground">{formatGrams(x.weightMg)}</p>}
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
                    <th className="px-5 py-2 font-medium">N°</th>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="hidden px-3 py-2 font-medium lg:table-cell">Type</th>
                    <th className="px-3 py-2 font-medium">Contrepartie</th>
                    <th className="px-3 py-2 font-medium">Métaux</th>
                    <th className="px-3 py-2 text-right font-medium">Poids</th>
                    <th className="px-5 py-2 text-right font-medium">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((x) => (
                    <tr key={x.p.id} className={cn('cursor-pointer hover:bg-muted/50', x.p.cancelledAt && 'text-muted-foreground')} onClick={() => router.push(`/achats/fiche?id=${x.p.id}`)}>
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12.5px]"><Link href={`/achats/fiche?id=${x.p.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{x.p.number}</Link></td>
                      <td className="whitespace-nowrap px-3 py-2.5">{fmtDate(x.p.at, 'dd/MM/yyyy')}</td>
                      <td className="hidden px-3 py-2.5 lg:table-cell"><span className="flex flex-wrap items-center gap-1">{PURCHASE_KIND_LABEL[x.p.kind]} {flags(x)}</span></td>
                      <td className="px-3 py-2.5">{x.name}<span className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground lg:hidden">{PURCHASE_KIND_LABEL[x.p.kind]} {flags(x)}</span></td>
                      <td className="px-3 py-2.5"><span className="flex flex-wrap gap-1">{x.metals.map((l) => <MetalBadge key={`${l.metal}-${l.fineness}`} metal={l.metal} fineness={l.fineness} />)}</span></td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{x.weightMg ? formatGrams(x.weightMg) : '—'}</td>
                      <td className={cn('whitespace-nowrap px-5 py-2.5 text-right font-mono tabular-nums', x.p.cancelledAt && 'line-through')}>{amount(x.p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pied : totaux de la vue filtrée (achats annulés exclus) */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/30 px-4 py-2.5 text-[12.5px] text-muted-foreground sm:px-5">
              <span>{rows.length} document{rows.length > 1 ? 's' : ''}{filtered ? ' dans ce filtre' : ''}{rows.length !== totals.count ? ` (${rows.length - totals.count} annulé${rows.length - totals.count > 1 ? 's' : ''}, hors totaux)` : ''}</span>
              {totals.paidCents > 0 && <span>Payé <span className="font-mono text-foreground">{money(totals.paidCents)}</span></span>}
              {totals.weightMg > 0 && <span>Poids <span className="font-mono text-foreground">{formatGrams(totals.weightMg)}</span></span>}
              {totals.fine.map(([m, mg]) => <span key={m}>{METAL_LABEL[m]} fin <span className="font-mono text-foreground">{formatGrams(mg)}</span></span>)}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
