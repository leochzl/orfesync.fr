'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CalendarClock, Plus, Store, Wallet } from 'lucide-react';
import { consignmentState, salesRate } from '@orfesync/consignment';
import { useTable } from '@/lib/hooks';
import { consignmentTodo, DUE_SOON_DAYS, type ConsignmentTodo } from '@/lib/domain/consignments';
import { Badge, Card, CardBody, EmptyState, KpiCard, PageHeader, Progress } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { cn, fmtDate, money, today as localToday } from '@/lib/utils';
import { ConsignmentStatusPill } from './status';
import { usePortalSync } from './use-portal-sync';
import { useRememberList } from '@/lib/url-state';

type View = 'encours' | 'atraiter' | 'echeance' | 'afacturer' | 'brouillons' | 'clos' | 'tous';
type Sort = 'boutique' | 'echeance' | 'recent' | 'valeur';
const SORTS: [Sort, string][] = [['boutique', 'Par boutique'], ['echeance', 'Échéance'], ['recent', 'Plus récents'], ['valeur', 'Valeur en boutique']];

/** Confiés : dépôts par boutique, ce qui demande une action sur chaque ligne, filtres et tri dans l'URL. */
export function ConsignmentList() {
  usePortalSync();
  useRememberList('/confies');
  const today = localToday();
  const consignments = useTable('consignments');
  const clients = useTable('clients');
  const pieces = useTable('pieces');
  const invoices = useTable('invoices');
  const [view, setView] = useUrlParam<View>('statut', 'encours');
  const [sortRaw, setSort] = useUrlParam<Sort>('tri', 'boutique');
  const [shopFilter, setShopFilter] = useUrlParam<string>('boutique', '');
  const sort = SORTS.some(([k]) => k === sortRaw) ? sortRaw : 'boutique';
  const [q, setQ] = useState('');

  const live = useMemo(() => consignments.filter((c) => !c.deletedAt), [consignments]);
  const shops = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  // Une passe : état, « à faire », texte de recherche (numéro, boutique, références et désignations des pièces).
  const rows = useMemo(() => {
    const pieceById = new Map(pieces.map((p) => [p.id, p]));
    const invoiceOk = new Set(invoices.filter((i) => !i.deletedAt && i.status !== 'cancelled').map((i) => i.id));
    return live.map((c) => {
      const st = consignmentState(c, c.declarations, c.returnedIds, c.missingIds, today);
      const hasInvoice = !!c.settlementInvoiceId && invoiceOk.has(c.settlementInvoiceId);
      const shopName = shops.get(c.shopId)?.name ?? 'Boutique';
      return {
        c,
        st,
        shopName,
        todo: consignmentTodo(c, st, hasInvoice),
        unbilledCents: c.status !== 'cancelled' && !hasInvoice ? st.dueCents : 0,
        text: [c.number, shopName, ...c.pieces.flatMap((p) => [p.ref, pieceById.get(p.pieceId)?.label ?? ''])].join(' '),
      };
    });
  }, [live, pieces, invoices, shops, today]);
  const rate = useMemo(() => {
    const modelOf = new Map(pieces.map((p) => [p.id, p.modelId]));
    return salesRate(live, Object.fromEntries(live.map((c) => [c.id, c.declarations])), (id) => modelOf.get(id));
  }, [live, pieces]);

  const isOpen = (s: string) => s === 'draft' || s === 'active' || s === 'returning';
  const inView = (r: (typeof rows)[number], v: View) =>
    v === 'tous' ? true
    : v === 'encours' ? isOpen(r.c.status) || r.todo?.kind === 'to_invoice'
    : v === 'atraiter' ? !!r.todo && r.todo.kind !== 'no_portal'
    : v === 'echeance' ? r.c.status === 'active' && r.st.daysToDue <= DUE_SOON_DAYS
    : v === 'afacturer' ? r.todo?.kind === 'to_invoice'
    : v === 'brouillons' ? r.c.status === 'draft'
    : !isOpen(r.c.status); // clos (y compris à facturer) et annulés

  const byShop = shopFilter ? rows.filter((r) => r.c.shopId === shopFilter) : rows;
  const count = (v: View) => byShop.filter((r) => inView(r, v)).length;
  const shown = byShop.filter((r) => inView(r, view) && matches(r.text, q));
  const cmp: Record<Sort, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
    boutique: (a, b) => (a.todo?.rank ?? 9) - (b.todo?.rank ?? 9) || b.c.startDate.localeCompare(a.c.startDate),
    echeance: (a, b) => Number(!isOpen(a.c.status)) - Number(!isOpen(b.c.status)) || a.c.dueDate.localeCompare(b.c.dueDate),
    recent: (a, b) => b.c.startDate.localeCompare(a.c.startDate),
    valeur: (a, b) => b.st.valuePublicCents - a.st.valuePublicCents,
  };
  shown.sort(cmp[sort]);

  const active = rows.filter((r) => r.c.status === 'active' || r.c.status === 'returning');
  const valuePublic = active.reduce((n, r) => n + r.st.valuePublicCents, 0);
  const unbilled = rows.reduce((n, r) => n + r.unbilledCents, 0);
  const soon = rows.filter((r) => r.c.status === 'active' && r.st.daysToDue <= DUE_SOON_DAYS).length;
  const shownValue = shown.reduce((n, r) => n + (r.c.status === 'active' || r.c.status === 'returning' ? r.st.valuePublicCents : 0), 0);
  const shownUnbilled = shown.reduce((n, r) => n + r.unbilledCents, 0);
  const shopOptions = useMemo(() => [...new Set(live.map((c) => c.shopId))].map((id) => ({ id, name: shops.get(id)?.name ?? 'Boutique' })).sort((a, b) => a.name.localeCompare(b.name, 'fr')), [live, shops]);
  const filtered = !!q || !!shopFilter || view !== 'encours';
  const clear = () => { setQ(''); setShopFilter(''); setView('tous'); };

  const groups = sort === 'boutique' ? [...shown.reduce((m, r) => m.set(r.c.shopId, [...(m.get(r.c.shopId) ?? []), r]), new Map<string, typeof shown>())] : [];
  // Boutiques qui demandent une action d'abord, puis par nom.
  groups.sort((a, b) => Math.min(...a[1].map((r) => r.todo?.rank ?? 9)) - Math.min(...b[1].map((r) => r.todo?.rank ?? 9)) || a[1][0]!.shopName.localeCompare(b[1][0]!.shopName, 'fr'));

  const line = (r: (typeof rows)[number], withShop: boolean) => {
    const { c, st } = r;
    const open = c.status === 'active' || c.status === 'returning';
    return (
      <Link key={c.id} href={`/confies/depot?id=${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 hover:bg-muted/60 pointer-coarse:py-3">
        <span className="min-w-[min(100%,14rem)] flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            {withShop && <span className="truncate font-medium">{r.shopName}</span>}
            <span className="font-mono text-xs">{c.number}</span>
            <span className="text-[12.5px] text-muted-foreground">du {fmtDate(c.startDate, 'd MMM yy')}</span>
          </span>
          <span className="block text-[13px] text-muted-foreground">
            {c.status === 'draft'
              ? `${c.pieces.length} pièce${c.pieces.length > 1 ? 's' : ''} à remettre`
              : <>
                  {open && <>{st.onDeposit.length} en boutique ({money(st.valuePublicCents)})</>}
                  {open && ' · '}{st.sold.length} vendue{st.sold.length > 1 ? 's' : ''}
                  {r.unbilledCents > 0 && <> · <span className="text-foreground">{money(r.unbilledCents)} net à régler</span></>}
                  {st.missing.length > 0 && <> · <span className="text-danger">{st.missing.length} manquante{st.missing.length > 1 ? 's' : ''}</span></>}
                </>}
          </span>
        </span>
        {c.status === 'active' && (
          <span className={cn('text-[12.5px] tabular', st.daysToDue < 0 ? 'font-medium text-danger' : st.daysToDue <= DUE_SOON_DAYS ? 'text-warning' : 'text-muted-foreground')}>
            {st.daysToDue < 0 ? `Échu depuis ${-st.daysToDue} j` : st.daysToDue === 0 ? 'Échéance aujourd’hui' : `Échéance ${fmtDate(c.dueDate, 'd MMM')}`}
          </span>
        )}
        {r.todo && r.todo.kind !== 'overdue' && <TodoBadge todo={r.todo} />}
        <ConsignmentStatusPill status={c.status} />
      </Link>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Confiés"
        description="Bijoux déposés en boutique : ils restent à vous jusqu’à la vente."
        actions={<Button asChild><Link href="/confies/depot?nouveau=1"><Plus /> Nouveau dépôt</Link></Button>}
      />
      {live.length === 0 ? (
        <Card>
          <EmptyState icon={<Store />} title="Aucun dépôt pour l’instant" description="Préparez un premier dépôt : choisissez la boutique et les pièces, faites signer le bon, partagez le lien du portail pour que la boutique déclare ses ventes." action={<Button asChild><Link href="/confies/depot?nouveau=1"><Plus /> Préparer un dépôt</Link></Button>} />
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <KpiCard icon={<Store />} label="Valeur en boutique" value={money(valuePublic)} hint="Prix public des pièces encore en dépôt" />
            <KpiCard icon={<Wallet />} label="Vendu, à régler" value={money(unbilled)} hint="Ventes au prix net sans facture de règlement" />
            <KpiCard icon={<CalendarClock />} label={`Échéance sous ${DUE_SOON_DAYS} j`} value={soon} tone={soon ? 'danger' : undefined} hint={soon ? 'Retours à préparer ou à récupérer' : undefined} />
          </div>

          <div className="space-y-3">
            <FilterChips
              label="Statut des dépôts"
              value={view}
              onChange={setView}
              options={[
                { value: 'encours', label: 'En cours', count: count('encours'), title: 'Brouillons, dépôts en boutique, retours en cours et dépôts clos restant à facturer' },
                { value: 'atraiter', label: 'À traiter', count: count('atraiter'), tone: 'primary' },
                { value: 'echeance', label: 'Échéance proche', count: count('echeance'), tone: 'danger' },
                { value: 'afacturer', label: 'À facturer', count: count('afacturer'), tone: 'warning' },
                { value: 'brouillons', label: 'Brouillons', count: count('brouillons') },
                { value: 'clos', label: 'Clos', count: count('clos') },
                { value: 'tous', label: 'Tous', count: byShop.length },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput value={q} onChange={setQ} placeholder="Boutique, n° de dépôt, référence de pièce…" className="min-w-56 flex-1" />
              {shopOptions.length > 1 && (
                <NativeSelect aria-label="Boutique" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={shopFilter} onChange={(e) => setShopFilter(e.target.value)}>
                  <option value="">Toutes les boutiques</option>
                  {shopOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </NativeSelect>
              )}
              <NativeSelect aria-label="Trier par" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </NativeSelect>
            </div>
          </div>

          {shown.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Store />}
                title={q ? 'Aucun résultat' : view === 'atraiter' ? 'Rien à traiter' : 'Rien dans ce filtre'}
                description={q ? `Aucun dépôt ne correspond à « ${q} ».` : view === 'atraiter' ? 'Aucun dépôt échu, à facturer ou à faire signer.' : undefined}
                action={filtered ? <Button variant="outline" onClick={clear}>Effacer les filtres</Button> : undefined}
              />
            </Card>
          ) : sort === 'boutique' ? (
            groups.map(([shopId, list]) => {
              const r = rate.byShop[shopId];
              const onDeposit = list.reduce((n, x) => n + (x.c.status === 'active' || x.c.status === 'returning' ? x.st.onDeposit.length : 0), 0);
              const due = list.reduce((n, x) => n + x.unbilledCents, 0);
              return (
                <Card key={shopId}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-5 py-3">
                    <div className="min-w-[min(100%,14rem)] flex-1">
                      <h3 className="truncate text-[15.5px] font-semibold"><Link href={`/clients/fiche?id=${shopId}`} className="hover:underline">{list[0]!.shopName}</Link></h3>
                      <p className="text-[12.5px] text-muted-foreground">
                        {onDeposit} pièce{onDeposit > 1 ? 's' : ''} en boutique{due > 0 ? ` · ${money(due)} net à régler` : ''}
                      </p>
                    </div>
                    {r && r.deposited > 0 && (
                      <div className="flex w-44 items-center gap-2" title={`${r.sold} vendue(s) sur ${r.deposited} déposée(s), tous dépôts confondus`}>
                        <Progress value={r.rate * 100} />
                        <span className="font-mono text-[12.5px] whitespace-nowrap">{Math.round(r.rate * 100)} % vendu</span>
                      </div>
                    )}
                  </div>
                  <CardBody className="divide-y p-0">{list.map((x) => line(x, false))}</CardBody>
                </Card>
              );
            })
          ) : (
            <Card><CardBody className="divide-y p-0">{shown.map((x) => line(x, true))}</CardBody></Card>
          )}

          {shown.length > 0 && (
            <p className="text-[12.5px] text-muted-foreground">
              {shown.length} dépôt{shown.length > 1 ? 's' : ''}
              {shownValue > 0 && <> · <span className="font-mono">{money(shownValue)}</span> en boutique</>}
              {shownUnbilled > 0 && <> · <span className="font-mono">{money(shownUnbilled)}</span> net à régler</>}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function TodoBadge({ todo }: { todo: ConsignmentTodo }) {
  return <Badge tone={todo.tone}>{todo.label}</Badge>;
}
