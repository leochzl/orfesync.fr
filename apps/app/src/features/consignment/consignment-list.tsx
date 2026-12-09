'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CalendarClock, Plus, Store, Wallet } from 'lucide-react';
import { consignmentState, salesRate, type ConsignmentStatus } from '@orfesync/consignment';
import { useTable } from '@/lib/hooks';
import { Card, CardBody, EmptyState, KpiCard, PageHeader, Progress } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { cn, fmtDate, money, today as localToday } from '@/lib/utils';
import { ConsignmentStatusPill } from './status';
import { usePortalSync } from './use-portal-sync';

type Filter = 'open' | 'closed' | 'all';
const OPEN: ConsignmentStatus[] = ['draft', 'active', 'returning'];

/** Confiés : dépôts par boutique et par statut, valeur en dépôt, taux d'écoulement. */
export function ConsignmentList() {
  usePortalSync();
  const today = localToday();
  const consignments = useTable('consignments');
  const clients = useTable('clients');
  const pieces = useTable('pieces');
  const [filter, setFilter] = useState<Filter>('open');

  const live = useMemo(() => consignments.filter((c) => !c.deletedAt), [consignments]);
  const states = useMemo(() => new Map(live.map((c) => [c.id, consignmentState(c, c.declarations, c.returnedIds, c.missingIds, today)])), [live, today]);
  const rate = useMemo(() => {
    const modelOf = new Map(pieces.map((p) => [p.id, p.modelId]));
    return salesRate(live, Object.fromEntries(live.map((c) => [c.id, c.declarations])), (id) => modelOf.get(id));
  }, [live, pieces]);
  const shops = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const active = live.filter((c) => c.status === 'active' || c.status === 'returning');
  const valuePublic = active.reduce((n, c) => n + (states.get(c.id)?.valuePublicCents ?? 0), 0);
  const due = live.filter((c) => c.status !== 'cancelled' && !c.settlementInvoiceId).reduce((n, c) => n + (states.get(c.id)?.dueCents ?? 0), 0);
  const soon = active.filter((c) => (states.get(c.id)?.daysToDue ?? 99) <= 14).length;

  const shown = live
    .filter((c) => (filter === 'open' ? OPEN.includes(c.status) : filter === 'closed' ? !OPEN.includes(c.status) : true))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const groups = [...shown.reduce((m, c) => m.set(c.shopId, [...(m.get(c.shopId) ?? []), c]), new Map<string, typeof shown>())];
  groups.sort((a, b) => (shops.get(a[0])?.name ?? '').localeCompare(shops.get(b[0])?.name ?? ''));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Confiés"
        description="Bijoux déposés en boutique : ils restent à vous jusqu’à la vente."
        actions={<Button asChild><Link href="/confies/depot?nouveau=1"><Plus /> Nouveau dépôt</Link></Button>}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard icon={<Store />} label="Valeur en boutique" value={money(valuePublic)} hint="Prix public des pièces encore en dépôt" />
        <KpiCard icon={<Wallet />} label="À facturer" value={money(due)} hint="Pièces vendues, au prix net, sans facture de règlement" />
        <KpiCard icon={<CalendarClock />} label="Échéance sous 14 j" value={soon} tone={soon ? 'danger' : undefined} />
      </div>
      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList>
          <TabsTrigger value="open">En cours</TabsTrigger>
          <TabsTrigger value="closed">Clos</TabsTrigger>
          <TabsTrigger value="all">Tous</TabsTrigger>
        </TabsList>
      </Tabs>
      {groups.length === 0 ? (
        <Card>
          <EmptyState icon={<Store />} title={filter === 'open' ? 'Aucun dépôt en cours' : 'Aucun dépôt'} description="Préparez un dépôt : choisissez la boutique et les pièces, faites signer le bon, partagez le lien du portail." action={<Button asChild variant="outline"><Link href="/confies/depot?nouveau=1">Préparer un dépôt</Link></Button>} />
        </Card>
      ) : (
        groups.map(([shopId, list]) => {
          const r = rate.byShop[shopId];
          return (
            <Card key={shopId}>
              <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3">
                <h3 className="min-w-0 flex-1 truncate text-[15.5px] font-semibold">{shops.get(shopId)?.name ?? 'Boutique'}</h3>
                {r && r.deposited > 0 && (
                  <div className="flex w-48 items-center gap-2" title={`${r.sold} vendue(s) sur ${r.deposited} déposée(s)`}>
                    <Progress value={r.rate * 100} />
                    <span className="font-mono text-[12.5px] whitespace-nowrap">{Math.round(r.rate * 100)} % vendu</span>
                  </div>
                )}
              </div>
              <CardBody className="divide-y p-0">
                {list.map((c) => {
                  const st = states.get(c.id)!;
                  return (
                    <Link key={c.id} href={`/confies/depot?id=${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 hover:bg-muted/60">
                      <span className="font-mono text-xs">{c.number}</span>
                      <span className="text-[13px] text-muted-foreground">{fmtDate(c.startDate)}</span>
                      <span className="min-w-0 flex-1 text-[13px]">
                        {c.pieces.length} pièce{c.pieces.length > 1 ? 's' : ''} · {st.sold.length} vendue{st.sold.length > 1 ? 's' : ''}
                        {c.status === 'active' && <> · {money(st.valuePublicCents)} en boutique</>}
                      </span>
                      {c.status === 'active' && (
                        <span className={cn('text-[12.5px]', st.daysToDue < 0 ? 'font-medium text-danger' : st.daysToDue <= 14 ? 'text-warning' : 'text-muted-foreground')}>
                          {st.daysToDue < 0 ? 'Échu le ' : 'Échéance '}{fmtDate(c.dueDate, 'd MMM')}
                        </span>
                      )}
                      <ConsignmentStatusPill status={c.status} />
                    </Link>
                  );
                })}
              </CardBody>
            </Card>
          );
        })
      )}
    </div>
  );
}
