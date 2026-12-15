'use client';
import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Store, Users } from 'lucide-react';
import { subMonths } from 'date-fns';
import { useTable, useWorkshop } from '@/lib/hooks';
import { addressLine, clientActivity, clientName, type ClientActivity } from '@/lib/domain/clients';
import { invoiceSummaries, isoDay } from '@/lib/domain/invoices';
import { NewClientDialog } from '@/features/clients/client-form';
import { ListFooter, SortSelect, useRememberList } from '@/components/ui/list-tools';
import { Button } from '@/components/ui/button';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Clients /></Suspense>;
}

type Quick = '' | 'du' | 'commande' | 'devis' | 'inactifs';
type Sort = 'nom' | 'dernier-achat' | 'total' | 'du';
const SORTS = [['nom', 'Nom'], ['dernier-achat', 'Dernier achat'], ['total', 'Total facturé'], ['du', 'Reste dû']] as const;
const NONE: ClientActivity = { dueCents: 0, overdue: false, spentCents: 0, openOrders: 0, readyOrders: 0, lateOrders: 0, pendingQuotes: 0, docs: 0 };

function Clients() {
  useRememberList('/clients');
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get('onglet') === 'boutiques' ? 'b2b' : 'b2c';
  const [quick, setQuick] = useUrlParam<Quick>('filtre', '');
  const [sort, setSort] = useUrlParam<Sort>('tri', 'nom');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(params.get('nouveau') === '1');
  const w = useWorkshop();
  const clients = useTable('clients');
  const invoices = useTable('invoices');
  const orders = useTable('orders');
  const today = isoDay();
  const yearAgo = useMemo(() => isoDay(subMonths(new Date(), 12)), []);

  // Un seul passage sur les documents et commandes, indépendant de la recherche et des filtres.
  const activity = useMemo(() => clientActivity(invoices, orders, invoiceSummaries(invoices, w, today), today), [invoices, orders, w, today]);

  const QUICK: Record<Exclude<Quick, ''>, (a: ClientActivity) => boolean> = {
    du: (a) => a.dueCents > 0,
    commande: (a) => a.openOrders + a.readyOrders > 0,
    devis: (a) => a.pendingQuotes > 0,
    inactifs: (a) => !!a.lastPurchaseAt && a.lastPurchaseAt < yearAgo,
  };
  const inTab = useMemo(() => clients.filter((c) => c.kind === tab).map((c) => ({ c, a: activity.get(c.id) ?? NONE, name: clientName(c) })), [clients, tab, activity]);
  const counts = useMemo(() => Object.fromEntries((Object.keys(QUICK) as (keyof typeof QUICK)[]).map((k) => [k, inTab.filter((x) => QUICK[k](x.a)).length])) as Record<keyof typeof QUICK, number>, [inTab]); // eslint-disable-line react-hooks/exhaustive-deps
  const nb = useMemo(() => ({ b2c: clients.filter((c) => c.kind === 'b2c').length, b2b: clients.filter((c) => c.kind === 'b2b').length }), [clients]);

  const shown = inTab
    .filter((x) => !quick || QUICK[quick]?.(x.a))
    .filter((x) => !q || matches(`${x.name} ${x.c.email ?? ''} ${x.c.phone ?? ''} ${x.c.address?.city ?? ''} ${x.c.address?.postalCode ?? ''} ${x.c.notes ?? ''} ${(x.c.ringSizes ?? []).join(' ')}`, q))
    .sort((a, b) => {
      if (sort === 'dernier-achat') return (b.a.lastPurchaseAt ?? '').localeCompare(a.a.lastPurchaseAt ?? '') || a.name.localeCompare(b.name, 'fr');
      if (sort === 'total') return b.a.spentCents - a.a.spentCents || a.name.localeCompare(b.name, 'fr');
      if (sort === 'du') return b.a.dueCents - a.a.dueCents || a.name.localeCompare(b.name, 'fr');
      return a.name.localeCompare(b.name, 'fr');
    });
  const dueTotal = shown.reduce((s, x) => s + x.a.dueCents, 0);
  const filtered = !!(q || quick);
  const clear = () => { setQ(''); setQuick(''); };

  return (
    <div className="min-w-0">
      <PageHeader title="Clients" description="Particuliers et boutiques (qui sont aussi vos dépositaires)." actions={<><DataMenu entity="clients" records={shown.map((x) => x.c) as never} /><Button onClick={() => setCreating(true)}><Plus />Nouveau client</Button></>} />
      <div className="mb-3 flex gap-1 border-b">
        {([['b2c', 'Particuliers', ''], ['b2b', 'Boutiques', 'boutiques']] as const).map(([k, label, slug]) => (
          <Link key={k} href={slug ? `/clients?onglet=${slug}` : '/clients'} className={cn('-mb-px border-b-2 px-3 py-2 text-[13.5px] pointer-coarse:py-3', tab === k ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {label} <span className="ml-1 text-[11.5px] text-muted-foreground">{nb[k]}</span>
          </Link>
        ))}
      </div>
      <Card>
        <div className="grid gap-3 border-b p-3 sm:p-4">
          <SearchInput className="w-full sm:max-w-sm" value={q} onChange={setQ} placeholder="Nom, e-mail, téléphone, ville, tour de doigt…" />
          <div className="flex flex-wrap items-center gap-2">
            <FilterChips<Quick> label="Filtrer les clients" value={quick} onChange={(v) => setQuick(v === quick ? '' : v)} options={[
              { value: '', label: 'Tous', count: inTab.length },
              { value: 'du', label: 'Solde dû', count: counts.du, tone: 'danger' },
              { value: 'commande', label: 'Commande en cours', count: counts.commande, tone: 'primary' },
              { value: 'devis', label: 'Devis en attente', count: counts.devis },
              { value: 'inactifs', label: 'Sans achat depuis 1 an', count: counts.inactifs, title: 'Ont déjà acheté, mais plus depuis 12 mois' },
            ]} />
            <SortSelect value={sort} onChange={setSort} options={SORTS} />
          </div>
        </div>
        {shown.length === 0 ? (
          filtered ? (
            <EmptyState title="Aucun résultat" description="Aucun client ne correspond à cette recherche ou à ce filtre." action={<Button variant="outline" onClick={clear}>Effacer les filtres</Button>} />
          ) : (
            <EmptyState icon={tab === 'b2b' ? <Store /> : <Users />} title={tab === 'b2b' ? 'Aucune boutique' : 'Aucun client'}
              description={tab === 'b2b' ? 'Ajoutez les boutiques où vous déposez vos pièces : leurs conditions de dépôt se règlent sur leur fiche.' : 'Vos clientes et clients apparaîtront ici, avec leurs achats et leurs commandes.'}
              action={<Button variant="outline" onClick={() => setCreating(true)}><Plus />Ajouter</Button>} />
          )
        ) : (
          <>
            <div className="divide-y">
              {shown.map(({ c, a, name }) => (
                <Link key={c.id} href={`/clients/fiche?id=${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{name}</p>
                    <p className="truncate text-[12.5px] text-muted-foreground">{[c.email, c.phone, addressLine(c.address)].filter(Boolean).join(' · ') || '—'}</p>
                    <Signals a={a} />
                  </div>
                  <div className="hidden w-32 shrink-0 text-right text-[12.5px] text-muted-foreground md:block">
                    {a.lastPurchaseAt ? <>Acheté le {fmtDate(a.lastPurchaseAt, 'd MMM yy')}</> : 'Pas d’achat'}
                    {a.spentCents > 0 && <span className="block font-mono">{money(a.spentCents)}</span>}
                  </div>
                  <div className="shrink-0 text-right max-md:empty:hidden md:w-24">
                    {a.dueCents > 0 && <span className={cn('font-mono text-[12.5px]', a.overdue ? 'font-medium text-danger' : 'text-warning')}>{money(a.dueCents)}<span className="block font-sans text-[11.5px]">{a.overdue ? 'en retard' : 'dû'}</span></span>}
                  </div>
                </Link>
              ))}
            </div>
            <ListFooter>
              <span>{shown.length} {tab === 'b2b' ? 'boutique' : 'client'}{shown.length > 1 ? 's' : ''}{filtered ? ` sur ${inTab.length}` : ''}</span>
              {dueTotal > 0 && <span>Reste dû : <b className="font-mono text-foreground">{money(dueTotal)}</b></span>}
            </ListFooter>
          </>
        )}
      </Card>
      <NewClientDialog open={creating} onOpenChange={setCreating} defaultKind={tab} onCreated={(id) => router.push(`/clients/fiche?id=${id}`)} />
    </div>
  );
}

/** Ce qui attend sur la ligne : commandes prêtes / en retard / en cours, devis envoyés. */
function Signals({ a }: { a: ClientActivity }) {
  const items: { text: string; tone: 'danger' | 'primary' | 'muted' }[] = [];
  if (a.readyOrders) items.push({ text: `${a.readyOrders} commande${a.readyOrders > 1 ? 's' : ''} prête${a.readyOrders > 1 ? 's' : ''} à remettre`, tone: 'primary' });
  if (a.lateOrders) items.push({ text: `${a.lateOrders} en retard`, tone: 'danger' });
  if (a.openOrders) items.push({ text: `${a.openOrders} commande${a.openOrders > 1 ? 's' : ''} en cours`, tone: 'muted' });
  if (a.pendingQuotes) items.push({ text: `${a.pendingQuotes} devis en attente`, tone: 'muted' });
  if (!items.length) return null;
  return (
    <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12px]">
      {items.map((x) => <span key={x.text} className={cn(x.tone === 'danger' ? 'font-medium text-danger' : x.tone === 'primary' ? 'font-medium text-primary-strong' : 'text-muted-foreground')}>{x.text}</span>)}
    </p>
  );
}
