'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, ShoppingBag, Truck } from 'lucide-react';
import { useTable } from '@/lib/hooks';
import { partyName, partyStats, type PartyKind } from '@/lib/domain/suppliers';
import { BackToList, useRememberList } from '@/components/ui/list-tools';
import { PartyDialog } from '@/features/suppliers/party-dialog';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><SuppliersPage /></Suspense>;
}

const SORTS = [
  ['nom', 'Nom'],
  ['recent', 'Dernier achat'],
  ['total', 'Total acheté'],
] as const;

function SuppliersPage() {
  const router = useRouter();
  const parties = useTable('counterparties');
  const purchases = useTable('purchases');
  const expenses = useTable('expenses');
  const [q, setQ] = useState('');
  const [kind, setKind] = useUrlParam<PartyKind>('type', 'supplier');
  const [sort, setSort] = useUrlParam<string>('tri', 'nom');
  const [creating, setCreating] = useState(false);
  useRememberList('/fournisseurs');

  const mine = useMemo(() => parties.filter((c) => c.kind === 'supplier' || c.kind === 'individual'), [parties]);
  const stats = useMemo(() => partyStats(mine, purchases, expenses), [mine, purchases, expenses]);
  const counts = { supplier: mine.filter((c) => c.kind === 'supplier').length, individual: mine.filter((c) => c.kind === 'individual').length };
  const rows = useMemo(() => {
    const list = mine
      .filter((c) => c.kind === kind && matches([partyName(c), c.email, c.phone, c.address?.city, c.idDocument?.number].filter(Boolean).join(' '), q))
      .map((c) => ({ c, s: stats.get(c.id)! }));
    const byName = (a: (typeof list)[number], b: (typeof list)[number]) => partyName(a.c).localeCompare(partyName(b.c), 'fr');
    if (sort === 'recent') return list.sort((a, b) => (b.s.lastAt ?? '').localeCompare(a.s.lastAt ?? '') || byName(a, b));
    if (sort === 'total') return list.sort((a, b) => b.s.totalCents + b.s.expenseCents - a.s.totalCents - a.s.expenseCents || byName(a, b));
    return list.sort(byName);
  }, [mine, kind, q, sort, stats]);
  const total = rows.reduce((n, r) => n + r.s.totalCents + r.s.expenseCents, 0);
  const individual = kind === 'individual';
  const open = (id: string) => router.push(`/fournisseurs/fiche?id=${id}`);

  return (
    <div className="space-y-4">
      <BackToList path="/achats" label="Achats & récupérations" />
      <PageHeader
        title="Fournisseurs"
        description="Ceux chez qui vous achetez votre matière et vos fournitures, et les particuliers à qui vous rachetez de vieux bijoux."
        actions={<>{!individual && <DataMenu entity="suppliers" />}<Button onClick={() => setCreating(true)}><Plus /> {individual ? 'Nouveau vendeur' : 'Nouveau fournisseur'}</Button></>}
      />
      <div className="sticky -top-5 z-20 -mx-3 sm:-mx-4 space-y-2 border-b bg-background px-3 sm:px-4 py-2.5 sm:-top-6 md:-mx-6 md:px-6 lg:-top-8 lg:-mx-8 lg:px-8">
        <FilterChips<PartyKind> label="Type" value={kind} onChange={setKind} options={[
          { value: 'supplier', label: 'Fournisseurs', count: counts.supplier },
          { value: 'individual', label: 'Vendeurs particuliers', count: counts.individual },
        ]} />
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={q} onChange={setQ} placeholder={individual ? 'Nom, ville, n° de pièce d’identité…' : 'Nom, e-mail, téléphone, ville…'} className="w-full sm:w-auto sm:min-w-56 sm:flex-1" />
          <NativeSelect aria-label="Trier par" value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 w-full text-[13px] sm:w-48 pointer-coarse:h-11">
            {SORTS.map(([v, l]) => <option key={v} value={v}>Tri : {l}</option>)}
          </NativeSelect>
        </div>
      </div>
      <Card>
        {rows.length === 0 ? (
          q.trim() ? <EmptyState icon={<Truck />} title="Aucun résultat" action={<Button variant="outline" onClick={() => setQ('')}>Effacer la recherche</Button>} />
          : individual
            ? <EmptyState icon={<ShoppingBag />} title="Aucun vendeur particulier" description="Ils s’ajoutent tout seuls à chaque rachat de vieux bijoux (identité, pièce d’identité) : le livre de police se remplit avec." action={<Button asChild variant="outline"><Link href="/achats/nouveau?type=particulier">Enregistrer un rachat</Link></Button>} />
            : <EmptyState icon={<Truck />} title="Aucun fournisseur pour l’instant" description="Ajoutez vos fournisseurs de métal, d’apprêts et d’emballages, ou importez-les. Ils se créent aussi au passage d’un achat fournisseur." action={<Button onClick={() => setCreating(true)}><Plus /> Ajouter un fournisseur</Button>} />
        ) : (
          <>
            {/* Téléphone : lignes compactes */}
            <ul className="divide-y md:hidden">
              {rows.map(({ c, s }) => (
                <li key={c.id}>
                  <Link href={`/fournisseurs/fiche?id=${c.id}`} className="flex items-start gap-3 px-4 py-3 active:bg-muted/60">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{partyName(c)}</p>
                      <p className="truncate text-[12.5px] text-muted-foreground">{[c.address?.city, c.phone ?? c.email].filter(Boolean).join(' · ') || '—'}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-[13px] tabular-nums">{money(s.totalCents + s.expenseCents)}</p>
                      <p className="text-[12px] text-muted-foreground">{s.lastAt ? fmtDate(s.lastAt.slice(0, 10)) : 'aucun achat'}</p>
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
                    <th className="px-5 py-2 font-medium">{individual ? 'Vendeur' : 'Fournisseur'}</th>
                    <th className="px-3 py-2 font-medium">Contact</th>
                    <th className="hidden px-3 py-2 font-medium lg:table-cell">Ville</th>
                    <th className="px-3 py-2 text-right font-medium">Achats</th>
                    {!individual && <th className="px-3 py-2 text-right font-medium">Dépenses</th>}
                    <th className="px-3 py-2 text-right font-medium">Total</th>
                    <th className="px-5 py-2 text-right font-medium">Dernier achat</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map(({ c, s }) => (
                    <tr key={c.id} className="cursor-pointer hover:bg-muted/50" onClick={() => open(c.id)}>
                      <td className="px-5 py-2.5">
                        <Link href={`/fournisseurs/fiche?id=${c.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{partyName(c)}</Link>
                        {individual && c.idDocument?.number && <p className="text-[12px] text-muted-foreground">Pièce n° <span className="font-mono">{c.idDocument.number}</span></p>}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{c.email || c.phone ? <>{c.email && <span className="block max-w-[15rem] break-all xl:max-w-none">{c.email}</span>}{c.phone && <span className="block whitespace-nowrap">{c.phone}</span>}</> : '—'}</td>
                      <td className="hidden px-3 py-2.5 text-muted-foreground lg:table-cell">{c.address?.city ?? '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.purchases || '—'}</td>
                      {!individual && <td className="px-3 py-2.5 text-right font-mono tabular-nums">{s.expenses || '—'}</td>}
                      <td className={cn('whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums', !(s.totalCents + s.expenseCents) && 'text-muted-foreground')}>{money(s.totalCents + s.expenseCents)}</td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right text-[12.5px] text-muted-foreground">{s.lastAt ? fmtDate(s.lastAt.slice(0, 10)) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/30 px-4 py-2.5 text-[12.5px] text-muted-foreground sm:px-5">
              <span>{rows.length} {individual ? `vendeur${rows.length > 1 ? 's' : ''}` : `fournisseur${rows.length > 1 ? 's' : ''}`}</span>
              {total > 0 && <span>Total acheté <span className="font-mono text-foreground">{money(total)}</span>{!individual && ' (achats et dépenses)'}</span>}
            </div>
          </>
        )}
      </Card>
      <PartyDialog open={creating} onOpenChange={setCreating} kind={kind} onSaved={open} />
    </div>
  );
}
