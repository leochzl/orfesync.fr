'use client';
import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Info } from 'lucide-react';
import { useTable } from '@/lib/hooks';
import { db } from '@/lib/data';
import { BANNER } from '@/lib/domain/accounting';
import { pendingCount } from '@/lib/domain/bank';
import { BankTab } from '@/features/accounting/bank-tab';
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
  ['releve', 'Relevé'],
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
  const bankLines = useTable('bankLines');
  const years = useMemo(() => {
    const s = new Set<number>([current, year]);
    for (const i of invoices) for (const p of i.payments) s.add(Number(p.at.slice(0, 4)));
    for (const e of expenses) s.add(Number(e.date.slice(0, 4)));
    for (const l of bankLines) s.add(Number(l.date.slice(0, 4)));
    return [...s].filter((y) => y > 2000).sort((a, b) => b - a);
  }, [invoices, expenses, bankLines, current, year]);
  // La période (?mois=) suit entre Recettes et Dépenses ; l'année reste partout.
  const month = params.get('mois');
  const href = (t: Tab, y = year) => `/compta?onglet=${t}${y !== current ? `&annee=${y}` : ''}${month && (t === 'recettes' || t === 'depenses') ? `&mois=${month}` : ''}`;
  const pending = useMemo(() => pendingCount(db(), bankLines.filter((l) => l.date.startsWith(String(year)))), [bankLines, expenses, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const noReceipt = useMemo(() => expenses.filter((e) => !e.deletedAt && !e.receiptBlobId && e.date.startsWith(String(year))).length, [expenses, year]);
  const badge: Partial<Record<Tab, { n: number; title: string }>> = {
    releve: { n: pending, title: 'opérations à classer' },
    depenses: { n: noReceipt, title: 'dépenses sans justificatif' },
  };

  return (
    <div className="min-w-0">
      <PageHeader title="Ma compta" description="Livre des recettes, achats, relevé bancaire, URSSAF micro-entreprise (BIC), seuils et exports."
        actions={
          <NativeSelect value={String(year)} onChange={(e) => router.replace(href(tab, Number(e.target.value)))} className="w-28">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </NativeSelect>
        } />
      <div role="note" className="mb-4 flex items-start gap-2 border border-info/25 bg-muted px-3 py-2.5 text-[13.5px]">
        <Info className="mt-0.5 size-4 shrink-0 text-info" />
        <p><span className="font-medium">{BANNER}</span> Les taux et seuils sont des paramètres datés ; OrfèSync ne remplace pas un conseil fiscal ou comptable.</p>
      </div>
      {/* Téléphone : les onglets défilent sur une ligne ; le compteur dit ce qui attend (opérations à classer, justificatifs manquants). */}
      <nav aria-label="Rubriques de Ma compta" className="mb-4 flex gap-1 overflow-x-auto border-b [scrollbar-width:none]">
        {TABS.map(([t, label]) => {
          const b = badge[t];
          return (
            <Link key={t} href={href(t)} aria-current={tab === t ? 'page' : undefined} className={cn('-mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-[13.5px] pointer-coarse:py-3', tab === t ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {label}
              {b && b.n > 0 ? <span title={`${b.n} ${b.title}`} className={cn('tabular px-1.5 text-[11.5px] font-medium', t === 'releve' ? 'bg-primary text-primary-foreground' : 'bg-warning-soft text-[oklch(0.5_0.12_65)]')}>{b.n}</span> : null}
            </Link>
          );
        })}
      </nav>
      {tab === 'recettes' && <RecettesTab year={year} />}
      {tab === 'depenses' && <DepensesTab year={year} />}
      {tab === 'releve' && <BankTab year={year} />}
      {tab === 'urssaf' && <UrssafTab key={year} year={year} />}
      {tab === 'seuils' && <SeuilsTab year={year} />}
      {tab === 'exports' && <ExportsTab year={year} />}
    </div>
  );
}
