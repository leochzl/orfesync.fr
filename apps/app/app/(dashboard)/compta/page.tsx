'use client';
import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Info } from 'lucide-react';
import { useTable } from '@/lib/hooks';
import { BANNER } from '@/lib/domain/accounting';
import { DepensesTab, ExportsTab, RecettesTab, SeuilsTab, UrssafTab } from '@/features/accounting/tabs';
import { PageHeader } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export default function Page() {
  return <Suspense><Compta /></Suspense>;
}

const TABS = [
  ['recettes', 'Recettes'],
  ['depenses', 'Dépenses & achats'],
  ['urssaf', 'URSSAF'],
  ['seuils', 'Seuils'],
  ['exports', 'Exports'],
] as const;
type Tab = (typeof TABS)[number][0];

function Compta() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = (TABS.some(([t]) => t === params.get('onglet')) ? params.get('onglet') : 'recettes') as Tab;
  const current = new Date().getFullYear();
  const year = Number(params.get('annee')) || current;
  const invoices = useTable('invoices');
  const expenses = useTable('expenses');
  const years = useMemo(() => {
    const s = new Set<number>([current, year]);
    for (const i of invoices) for (const p of i.payments) s.add(Number(p.at.slice(0, 4)));
    for (const e of expenses) s.add(Number(e.date.slice(0, 4)));
    return [...s].filter((y) => y > 2000).sort((a, b) => b - a);
  }, [invoices, expenses, current, year]);
  const href = (t: Tab, y = year) => `/compta?onglet=${t}${y !== current ? `&annee=${y}` : ''}`;

  return (
    <div className="min-w-0">
      <PageHeader title="Ma compta" description="Livre des recettes, achats, URSSAF micro-entreprise (BIC), seuils et exports."
        actions={
          <NativeSelect value={String(year)} onChange={(e) => router.replace(href(tab, Number(e.target.value)))} className="w-28">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </NativeSelect>
        } />
      <div role="note" className="mb-4 flex items-start gap-2 border border-info/25 bg-muted px-3 py-2.5 text-[13.5px]">
        <Info className="mt-0.5 size-4 shrink-0 text-info" />
        <p><span className="font-medium">{BANNER}</span> Les taux et seuils sont des paramètres datés ; OrfèSync ne remplace pas un conseil fiscal ou comptable.</p>
      </div>
      <div className="mb-4 flex flex-wrap gap-1 border-b">
        {TABS.map(([t, label]) => (
          <Link key={t} href={href(t)} className={cn('-mb-px border-b-2 px-3 py-2 text-[13.5px]', tab === t ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>
        ))}
      </div>
      {tab === 'recettes' && <RecettesTab year={year} />}
      {tab === 'depenses' && <DepensesTab year={year} />}
      {tab === 'urssaf' && <UrssafTab key={year} year={year} />}
      {tab === 'seuils' && <SeuilsTab year={year} />}
      {tab === 'exports' && <ExportsTab year={year} />}
    </div>
  );
}
