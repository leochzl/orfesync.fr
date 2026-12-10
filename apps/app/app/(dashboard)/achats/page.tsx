'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, ShoppingBag } from 'lucide-react';
import { formatGrams } from '@orfesync/metals';
import type { Purchase } from '@orfesync/db-local';
import { useById, useTable } from '@/lib/hooks';
import { PURCHASE_KIND_LABEL } from '@/lib/domain/purchases';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { MetalBadge, StatusPill } from '@/components/metal';
import { cn, fmtDate, money } from '@/lib/utils';

type Filter = 'all' | Purchase['kind'];

/** Achats & récupérations : fournisseurs, particuliers, matière des clientes. */
export default function PurchasesPage() {
  const router = useRouter();
  const purchases = useTable('purchases');
  const counterparties = useById('counterparties');
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return purchases
      .filter((p) => filter === 'all' || p.kind === filter)
      .map((p) => {
        const c = counterparties.get(p.counterpartyId);
        return { p, name: c ? [c.firstName, c.name].filter(Boolean).join(' ') : '—' };
      })
      .filter(({ p, name }) => !needle || name.toLowerCase().includes(needle) || p.number.toLowerCase().includes(needle) || p.lines.some((l) => l.designation.toLowerCase().includes(needle)))
      .sort((a, b) => b.p.at.localeCompare(a.p.at));
  }, [purchases, counterparties, filter, q]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Achats & récupérations"
        description="Chaque achat entre en stock et, pour l’or, l’argent, le platine et le palladium, au livre de police."
        actions={<>
          <DataMenu entity="suppliers" />
          <Button asChild><Link href="/achats/nouveau?type=particulier"><Plus /> Achat à un particulier</Link></Button>
          <Button asChild variant="outline"><Link href="/achats/nouveau?type=fournisseur">Fournisseur</Link></Button>
          <Button asChild variant="outline"><Link href="/achats/nouveau?type=cliente">Matière cliente</Link></Button>
        </>}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b px-5 pt-2">
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)} className="min-w-0 flex-1">
            <TabsList className="border-b-0">
              <TabsTrigger value="all">Tous</TabsTrigger>
              {(Object.keys(PURCHASE_KIND_LABEL) as Purchase['kind'][]).map((k) => <TabsTrigger key={k} value={k}>{PURCHASE_KIND_LABEL[k]}</TabsTrigger>)}
            </TabsList>
          </Tabs>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, numéro, objet…" className="mb-2 h-8 w-52" />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<ShoppingBag />} title="Aucun achat" description="Un achat de vieux bijoux à un particulier se saisit au téléphone, en une page." action={<Button asChild variant="outline"><Link href="/achats/nouveau?type=particulier"><Plus /> Premier achat</Link></Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[13.5px]">
              <thead className="border-b text-left text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-5 py-2 font-medium">N°</th>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Contrepartie</th>
                  <th className="px-3 py-2 font-medium">Métaux</th>
                  <th className="px-3 py-2 text-right font-medium">Poids</th>
                  <th className="px-5 py-2 text-right font-medium">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map(({ p, name }) => {
                  const metals = [...new Map(p.lines.filter((l) => l.metal).map((l) => [`${l.metal}-${l.fineness}`, l])).values()];
                  const weight = p.lines.reduce((s, l) => s + (l.weightMg ?? 0), 0);
                  return (
                    <tr key={p.id} className={cn('cursor-pointer hover:bg-muted/50', p.cancelledAt && 'text-muted-foreground')} onClick={() => router.push(`/achats/fiche?id=${p.id}`)}>
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12.5px]"><Link href={`/achats/fiche?id=${p.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{p.number}</Link></td>
                      <td className="whitespace-nowrap px-3 py-2.5">{fmtDate(p.at, 'dd/MM/yyyy')}</td>
                      <td className="px-3 py-2.5">{PURCHASE_KIND_LABEL[p.kind]} {p.cancelledAt && <StatusPill tone="danger" className="ml-1">Annulé</StatusPill>}</td>
                      <td className="px-3 py-2.5">{name}</td>
                      <td className="px-3 py-2.5"><span className="flex flex-wrap gap-1">{metals.map((l) => <MetalBadge key={`${l.metal}-${l.fineness}`} metal={l.metal} fineness={l.fineness} />)}</span></td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{weight ? formatGrams(weight) : '—'}</td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right font-mono tabular-nums">{p.kind === 'client_material' ? '—' : money(p.totalCents)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
