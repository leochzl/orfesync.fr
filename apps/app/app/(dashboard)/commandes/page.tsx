'use client';
import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { ClipboardList, Plus } from 'lucide-react';
import type { Order } from '@orfesync/db-local';
import { useTable, useWorkshop } from '@/lib/hooks';
import { clientName } from '@/lib/domain/clients';
import { invoiceSummaries, isoDay } from '@/lib/domain/invoices';
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE, ORDER_TYPE_LABEL, dueLabel, orderBalances, orderProgress, type OrderType } from '@/lib/domain/orders';
import { ListFooter, SortSelect, useRememberList } from '@/components/ui/list-tools';
import { Button } from '@/components/ui/button';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { FilterChips } from '@/components/ui/filter-chips';
import { NativeSelect } from '@/components/ui/input';
import { SearchInput, matches } from '@/components/ui/search-input';
import { StatusPill } from '@/components/metal';
import { useUrlParam } from '@/lib/url-state';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Orders /></Suspense>;
}

/** Étapes de la liste (`?onglet=`, valeurs historiques gardées : en-cours, pretes, livrees, toutes). */
type Tab = 'a-faire' | 'en-cours' | 'pretes' | 'retard' | 'livrees' | 'annulees' | 'toutes';
type Sort = 'echeance' | 'recentes' | 'client' | 'numero';
const SORTS = [['echeance', 'Date promise'], ['recentes', 'Plus récentes'], ['client', 'Client'], ['numero', 'Numéro']] as const;

function Orders() {
  useRememberList('/commandes');
  const [tab, setTab] = useUrlParam<Tab>('onglet', 'a-faire');
  const [type, setType] = useUrlParam<OrderType | ''>('type', '');
  const [sort, setSort] = useUrlParam<Sort>('tri', 'echeance');
  const [q, setQ] = useState('');
  const w = useWorkshop();
  const orders = useTable('orders');
  const clients = useTable('clients');
  const invoices = useTable('invoices');
  const today = isoDay();
  const names = useMemo(() => new Map(clients.map((c) => [c.id, clientName(c)])), [clients]);
  const balances = useMemo(() => orderBalances(orders, invoices, invoiceSummaries(invoices, w, today)), [orders, invoices, w, today]);

  const rows = useMemo(
    () => orders.filter((o) => !o.deletedAt).map((o) => ({ o, p: orderProgress(o, today), client: names.get(o.clientId) ?? '', due: balances.get(o.id) ?? 0 })),
    [orders, today, names, balances],
  );
  const MATCH: Record<Tab, (x: (typeof rows)[number]) => boolean> = {
    'a-faire': (x) => x.o.status === 'open' || x.o.status === 'ready',
    'en-cours': (x) => x.o.status === 'open',
    pretes: (x) => x.o.status === 'ready',
    retard: (x) => x.p.late,
    livrees: (x) => x.o.status === 'delivered',
    annulees: (x) => x.o.status === 'cancelled',
    toutes: () => true,
  };
  const ofType = rows.filter((x) => !type || x.o.type === type);
  const count = (t: Tab) => ofType.filter(MATCH[t]).length;
  const match = MATCH[tab] ?? MATCH['a-faire'];

  const shown = ofType
    .filter(match)
    .filter((x) => !q || matches(`${x.o.number} ${x.o.title} ${x.client} ${ORDER_TYPE_LABEL[x.o.type]} ${x.o.notes ?? ''}`, q))
    .sort((a, b) => {
      if (sort === 'recentes') return b.o.createdAt.localeCompare(a.o.createdAt);
      if (sort === 'client') return a.client.localeCompare(b.client, 'fr') || byDue(a.o, b.o);
      if (sort === 'numero') return b.o.number.localeCompare(a.o.number);
      return byDue(a.o, b.o);
    });
  const lateInView = shown.filter((x) => x.p.late).length;
  const dueInView = shown.reduce((s, x) => s + x.due, 0);
  const filtered = !!(q || type || tab !== 'a-faire');
  const clear = () => { setQ(''); setType(''); setTab(''); };

  return (
    <div className="min-w-0">
      <PageHeader title="Sur mesure" description="Commandes de vos clientes : créations, transformations et réparations, du devis à la remise." actions={<><DataMenu entity="orders" /><Button asChild><Link href="/commandes/fiche?nouveau=1"><Plus />Nouvelle commande</Link></Button></>} />
      <Card>
        <div className="grid gap-3 border-b p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput className="w-full sm:max-w-sm" value={q} onChange={setQ} placeholder="Numéro, titre, cliente…" />
            <NativeSelect className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={type} onChange={(e) => setType(e.target.value as OrderType | '')}>
              <option value="">Tous les types</option>
              {(Object.keys(ORDER_TYPE_LABEL) as OrderType[]).map((t) => <option key={t} value={t}>{ORDER_TYPE_LABEL[t]}</option>)}
            </NativeSelect>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterChips<Tab> label="Étape" value={tab} onChange={setTab} options={[
              { value: 'a-faire', label: 'À l’atelier', count: count('a-faire'), title: 'En cours et prêtes à remettre' },
              { value: 'en-cours', label: 'En cours', count: count('en-cours') },
              { value: 'pretes', label: 'Prêtes à remettre', count: count('pretes'), tone: 'primary' },
              { value: 'retard', label: 'En retard', count: count('retard'), tone: 'danger' },
              { value: 'livrees', label: 'Livrées', count: count('livrees') },
              { value: 'annulees', label: 'Annulées', count: count('annulees') },
              { value: 'toutes', label: 'Toutes', count: ofType.length },
            ]} />
            <SortSelect value={sort} onChange={setSort} options={SORTS} />
          </div>
        </div>
        {shown.length === 0 ? (
          filtered && rows.length ? (
            <EmptyState icon={<ClipboardList />} title={q ? 'Aucun résultat' : 'Rien dans ce filtre'} description={tab === 'retard' ? 'Aucune commande en retard : tout est dans les temps.' : tab === 'pretes' ? 'Aucune commande prête à remettre pour l’instant.' : undefined} action={<Button variant="outline" onClick={clear}>Effacer les filtres</Button>} />
          ) : (
            <EmptyState icon={<ClipboardList />} title="Aucune commande" description="Une bague sur-mesure, une transformation avec l’or de la cliente, une réparation : tout se suit ici, étape par étape."
              action={<Button asChild variant="outline"><Link href="/commandes/fiche?nouveau=1"><Plus />Nouvelle commande</Link></Button>} />
          )
        ) : (
          <>
            <div className="divide-y">
              {shown.map(({ o, p, client, due }) => (
                <Link key={o.id} href={`/commandes/fiche?id=${o.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-muted/60 sm:grid-cols-[110px_1fr_130px_130px_110px]">
                  <span className="hidden font-mono text-[12px] sm:block">{o.number}<span className="block text-[11.5px] text-muted-foreground">{ORDER_TYPE_LABEL[o.type]}</span></span>
                  <span className="col-start-1 row-start-1 min-w-0 sm:col-start-auto sm:row-start-auto">
                    <span className="block truncate">{o.title}</span>
                    <span className="block truncate text-[12.5px] text-muted-foreground">{client}<span className="sm:hidden"> · {ORDER_TYPE_LABEL[o.type]}</span>{p.next && o.status === 'open' ? ` · ${p.next}` : ''}</span>
                  </span>
                  <span className="col-start-1 row-start-2 flex items-center gap-2 text-[12px] text-muted-foreground sm:col-start-auto sm:row-start-auto">
                    {p.total > 0 && <span className="h-1.5 w-14 bg-muted"><span className={cn('block h-full', o.status === 'ready' || p.done === p.total ? 'bg-success' : 'bg-primary')} style={{ width: `${Math.round((p.done / p.total) * 100)}%` }} /></span>}
                    <span className="tabular">{p.done}/{p.total}</span>
                    {due > 0 && <span className="font-mono text-warning sm:hidden">reste {money(due)}</span>}
                  </span>
                  <span className={cn('col-start-2 row-start-1 text-right text-[12.5px] sm:col-start-auto sm:row-start-auto sm:text-left', p.late ? 'font-medium text-danger' : p.daysLeft !== undefined && p.daysLeft <= 3 ? 'text-warning' : 'text-muted-foreground')}>
                    {o.dueDate ? fmtDate(o.dueDate, 'd MMM') : ''}
                    {p.daysLeft !== undefined && <span className="block text-[11.5px]">{dueLabel(p.daysLeft)}</span>}
                  </span>
                  <span className="col-start-2 row-start-2 text-right sm:col-start-auto sm:row-start-auto">
                    <StatusPill tone={p.late ? 'danger' : ORDER_STATUS_TONE[o.status]}>{p.late ? 'En retard' : ORDER_STATUS_LABEL[o.status]}</StatusPill>
                    {due > 0 && <span className="hidden font-mono text-[11.5px] text-warning sm:block">reste {money(due)}</span>}
                  </span>
                </Link>
              ))}
            </div>
            <ListFooter>
              <span>{shown.length} commande{shown.length > 1 ? 's' : ''}{lateInView ? <> · <span className="font-medium text-danger">{lateInView} en retard</span></> : ''}</span>
              {dueInView > 0 && <span>Reste à encaisser : <b className="font-mono text-foreground">{money(dueInView)}</b></span>}
            </ListFooter>
          </>
        )}
      </Card>
    </div>
  );
}

/** Date promise la plus proche d'abord ; sans date à la fin ; puis la plus récente. */
const byDue = (a: Order, b: Order) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.createdAt.localeCompare(a.createdAt);
