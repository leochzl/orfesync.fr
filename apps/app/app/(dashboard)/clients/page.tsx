'use client';
import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Search, Store, Users } from 'lucide-react';
import { useTable, useWorkshop } from '@/lib/hooks';
import { addressLine, clientName } from '@/lib/domain/clients';
import { netBalance } from '@/lib/domain/invoices';
import { NewClientDialog } from '@/features/clients/client-form';
import { Button } from '@/components/ui/button';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Clients /></Suspense>;
}

function Clients() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get('onglet') === 'boutiques' ? 'b2b' : 'b2c';
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(params.get('nouveau') === '1');
  const w = useWorkshop();
  const clients = useTable('clients');
  const invoices = useTable('invoices');
  const orders = useTable('orders');

  const stats = useMemo(() => {
    const m = new Map<string, { due: number; docs: number; openOrders: number }>();
    for (const r of invoices) {
      if (r.deletedAt || !r.clientId || r.status === 'draft') continue;
      const s = m.get(r.clientId) ?? { due: 0, docs: 0, openOrders: 0 };
      s.docs++;
      if (r.kind === 'invoice' || r.kind === 'deposit') s.due += Math.max(0, netBalance(r, invoices, w));
      m.set(r.clientId, s);
    }
    for (const o of orders) {
      if (o.deletedAt || (o.status !== 'open' && o.status !== 'ready')) continue;
      const s = m.get(o.clientId) ?? { due: 0, docs: 0, openOrders: 0 };
      s.openOrders++;
      m.set(o.clientId, s);
    }
    return m;
  }, [invoices, orders, w]);

  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const shown = clients
    .filter((c) => c.kind === tab)
    .filter((c) => !q || norm(`${clientName(c)} ${c.email ?? ''} ${c.phone ?? ''} ${c.address?.city ?? ''}`).includes(norm(q)))
    .sort((a, b) => clientName(a).localeCompare(clientName(b), 'fr'));
  const nb = { b2c: clients.filter((c) => c.kind === 'b2c').length, b2b: clients.filter((c) => c.kind === 'b2b').length };

  return (
    <div className="min-w-0">
      <PageHeader title="Clients" description="Particuliers et boutiques (qui sont aussi vos dépositaires)." actions={<><DataMenu entity="clients" records={shown as never} /><Button onClick={() => setCreating(true)}><Plus />Nouveau client</Button></>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 border-b">
          {([['b2c', 'Particuliers', ''], ['b2b', 'Boutiques', 'boutiques']] as const).map(([k, label, slug]) => (
            <Link key={k} href={slug ? `/clients?onglet=${slug}` : '/clients'} className={cn('-mb-px border-b-2 px-3 py-2 text-[13.5px]', tab === k ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {label} <span className="ml-1 text-[11.5px] text-muted-foreground">{nb[k]}</span>
            </Link>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Nom, e-mail, ville…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <Card>
        {shown.length === 0 ? (
          <EmptyState icon={tab === 'b2b' ? <Store /> : <Users />} title={q ? 'Aucun résultat' : tab === 'b2b' ? 'Aucune boutique' : 'Aucun client'}
            description={tab === 'b2b' ? 'Ajoutez les boutiques où vous déposez vos pièces : leurs conditions de dépôt se règlent sur leur fiche.' : 'Vos clientes et clients apparaîtront ici, avec leurs achats et leurs commandes.'}
            action={<Button variant="outline" onClick={() => setCreating(true)}><Plus />Ajouter</Button>} />
        ) : (
          <div className="divide-y">
            {shown.map((c) => {
              const s = stats.get(c.id);
              return (
                <Link key={c.id} href={`/clients/fiche?id=${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{clientName(c)}</p>
                    <p className="truncate text-[12.5px] text-muted-foreground">{[c.email, c.phone, addressLine(c.address)].filter(Boolean).join(' · ') || '—'}</p>
                  </div>
                  {s?.openOrders ? <span className="hidden text-[12.5px] text-muted-foreground sm:inline">{s.openOrders} commande(s) en cours</span> : null}
                  {s?.due ? <span className="font-mono text-[12.5px] text-danger">{money(s.due)} dû</span> : null}
                </Link>
              );
            })}
          </div>
        )}
      </Card>
      <NewClientDialog open={creating} onOpenChange={setCreating} defaultKind={tab} onCreated={(id) => router.push(`/clients/fiche?id=${id}`)} />
    </div>
  );
}
