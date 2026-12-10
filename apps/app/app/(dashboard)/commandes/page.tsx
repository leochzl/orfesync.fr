'use client';
import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ClipboardList, Plus, Search } from 'lucide-react';
import { useTable } from '@/lib/hooks';
import { clientName } from '@/lib/domain/clients';
import { isoDay } from '@/lib/domain/invoices';
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE, ORDER_TYPE_LABEL } from '@/lib/domain/orders';
import { Button } from '@/components/ui/button';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusPill } from '@/components/metal';
import { cn, fmtDate } from '@/lib/utils';

export default function Page() {
  return <Suspense><Orders /></Suspense>;
}

const TABS = [
  ['en-cours', 'En cours', (s: string) => s === 'open'],
  ['pretes', 'Prêtes', (s: string) => s === 'ready'],
  ['livrees', 'Livrées', (s: string) => s === 'delivered'],
  ['toutes', 'Toutes', () => true],
] as const;

function Orders() {
  const tab = useSearchParams().get('onglet') ?? 'en-cours';
  const [q, setQ] = useState('');
  const orders = useTable('orders');
  const clients = useTable('clients');
  const names = useMemo(() => new Map(clients.map((c) => [c.id, clientName(c)])), [clients]);
  const today = isoDay();
  const match = TABS.find((t) => t[0] === tab)?.[2] ?? TABS[0][2];
  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const shown = orders
    .filter((o) => !o.deletedAt && match(o.status))
    .filter((o) => !q || norm(`${o.number} ${o.title} ${names.get(o.clientId) ?? ''}`).includes(norm(q)))
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="min-w-0">
      <PageHeader title="Commandes" description="Créations, sur-mesure, transformations et réparations." actions={<><DataMenu entity="orders" /><Button asChild><Link href="/commandes/fiche?nouveau=1"><Plus />Nouvelle commande</Link></Button></>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 border-b">
          {TABS.map(([t, label, m]) => (
            <Link key={t} href={`/commandes?onglet=${t}`} className={cn('-mb-px border-b-2 px-3 py-2 text-[13.5px]', tab === t ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {label} <span className="ml-1 text-[11.5px] text-muted-foreground">{orders.filter((o) => !o.deletedAt && m(o.status)).length || ''}</span>
            </Link>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Numéro, titre, cliente…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <Card>
        {shown.length === 0 ? (
          <EmptyState icon={<ClipboardList />} title="Aucune commande" description="Une bague sur-mesure, une transformation avec l’or de la cliente, une réparation : tout se suit ici, étape par étape." />
        ) : (
          <div className="divide-y">
            {shown.map((o) => {
              const next = o.steps.find((s) => !s.done);
              const done = o.steps.filter((s) => s.done).length;
              return (
                <Link key={o.id} href={`/commandes/fiche?id=${o.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-muted/60 sm:grid-cols-[120px_1fr_150px_110px_100px]">
                  <span className="font-mono text-[12px]">{o.number}<span className="block text-[11.5px] text-muted-foreground">{ORDER_TYPE_LABEL[o.type]}</span></span>
                  <span className="min-w-0 truncate">{o.title}<span className="block truncate text-[12.5px] text-muted-foreground">{names.get(o.clientId)}{next && o.status === 'open' ? ` · ${next.label}` : ''}</span></span>
                  <span className="hidden text-[12.5px] text-muted-foreground sm:block">{done}/{o.steps.length} étapes</span>
                  <span className={cn('text-[12.5px]', o.dueDate && o.dueDate < today && (o.status === 'open' || o.status === 'ready') ? 'font-medium text-danger' : 'text-muted-foreground')}>{o.dueDate ? fmtDate(o.dueDate, 'd MMM') : ''}</span>
                  <span className="sm:text-right"><StatusPill tone={ORDER_STATUS_TONE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</StatusPill></span>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
