'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, FileText, Plus, Receipt, Search, Wallet } from 'lucide-react';
import { checkContinuity } from '@orfesync/finance';
import { useTable, useWorkshop } from '@/lib/hooks';
import { KIND_LABEL, STATUS_LABEL, STATUS_TONE, displayStatus, isoDay, netBalance, totalsOf, type DisplayStatus } from '@/lib/domain/invoices';
import { clientName } from '@/lib/domain/clients';
import { Button } from '@/components/ui/button';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, KpiCard, PageHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusPill } from '@/components/metal';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Invoices /></Suspense>;
}

const TABS = [
  ['a-encaisser', 'À encaisser'],
  ['retard', 'En retard'],
  ['brouillons', 'Brouillons'],
  ['devis', 'Devis'],
  ['payees', 'Payées'],
  ['avoirs', 'Avoirs'],
  ['tout', 'Tout'],
] as const;
type Tab = (typeof TABS)[number][0];

const MATCH: Record<Tab, (s: DisplayStatus, kind: string) => boolean> = {
  'a-encaisser': (s) => s === 'unpaid' || s === 'partial' || s === 'overdue',
  retard: (s) => s === 'overdue',
  brouillons: (s) => s === 'draft',
  devis: (s, k) => k === 'quote' && s !== 'draft',
  payees: (s, k) => (s === 'paid' || s === 'credited') && k !== 'credit_note',
  avoirs: (s, k) => k === 'credit_note' && s !== 'draft',
  tout: () => true,
};

function Invoices() {
  const router = useRouter();
  const params = useSearchParams();
  const tab = (params.get('onglet') as Tab) ?? 'a-encaisser';
  const [q, setQ] = useState('');
  const w = useWorkshop();
  const invoices = useTable('invoices');
  const clients = useTable('clients');
  const today = isoDay();
  const byClient = useMemo(() => new Map(clients.map((c) => [c.id, clientName(c)])), [clients]);

  const rows = useMemo(
    () =>
      invoices
        .filter((r) => !r.deletedAt)
        .map((r) => ({ r, status: displayStatus(r, invoices, w, today), total: totalsOf(r, w).ttcCents, balance: r.status === 'draft' || r.kind === 'quote' ? 0 : netBalance(r, invoices, w), client: r.clientSnapshot?.name ?? byClient.get(r.clientId ?? '') ?? '' })),
    [invoices, w, today, byClient],
  );
  const counts = useMemo(() => Object.fromEntries(TABS.map(([t]) => [t, rows.filter((x) => MATCH[t](x.status, x.r.kind)).length])) as Record<Tab, number>, [rows]);
  useEffect(() => {
    if (!params.get('onglet') && counts['a-encaisser'] === 0 && rows.length) router.replace(`/factures?onglet=${counts.brouillons ? 'brouillons' : 'tout'}`);
  }, [counts, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const shown = rows
    .filter((x) => MATCH[tab](x.status, x.r.kind))
    .filter((x) => !q || norm(`${x.r.number ?? ''} ${x.client} ${x.r.lines.map((l) => l.label).join(' ')}`).includes(norm(q)))
    .sort((a, b) => (b.r.issuedAt ?? b.r.createdAt).localeCompare(a.r.issuedAt ?? a.r.createdAt));

  const due = rows.filter((x) => MATCH['a-encaisser'](x.status, x.r.kind)).reduce((s, x) => s + Math.max(0, x.balance), 0);
  const late = rows.filter((x) => x.status === 'overdue').reduce((s, x) => s + Math.max(0, x.balance), 0);
  const continuity = useMemo(() => checkContinuity(invoices.filter((r) => !r.deletedAt && r.number).map((r) => r.number!)), [invoices]);

  return (
    <div className="min-w-0">
      <PageHeader title="Factures" description="Devis, factures, acomptes et avoirs."
        actions={<>
          <DataMenu entity="invoices" />
          <Button asChild variant="outline"><Link href="/factures/fiche?nouveau=1&type=quote"><FileText />Nouveau devis</Link></Button>
          <Button asChild><Link href="/factures/fiche?nouveau=1"><Plus />Nouvelle facture</Link></Button>
        </>} />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard icon={<Wallet />} label="À encaisser" value={money(due)} hint={`${counts['a-encaisser']} document(s)`} />
        <KpiCard icon={<Receipt />} label="En retard" value={money(late)} hint={`${counts.retard} facture(s)`} tone={late ? 'danger' : undefined} />
      </div>
      {!continuity.ok && (
        <div className="mb-4 flex gap-2 border border-warning/40 bg-warning-soft p-3 text-[13.5px]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Numérotation à vérifier</p>
            {continuity.issues.map((i) => (
              <p key={`${i.kind}${i.series}${i.year}`}>{KIND_LABEL[i.kind]}s série {i.series} {i.year} : {i.missing.length ? `numéros absents ${i.missing.join(', ')}` : ''}{i.missing.length && i.duplicates.length ? ' · ' : ''}{i.duplicates.length ? `doublons ${i.duplicates.join(', ')}` : ''}. Un appareil n’est peut-être pas encore synchronisé.</p>
            ))}
          </div>
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 border-b">
          {TABS.map(([t, label]) => (
            <Link key={t} href={`/factures?onglet=${t}`} className={cn('-mb-px border-b-2 px-3 py-2 text-[13.5px]', tab === t ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {label}{counts[t] ? <span className="ml-1.5 text-[11.5px] text-muted-foreground">{counts[t]}</span> : null}
            </Link>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" placeholder="Numéro, client, désignation…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <Card>
        {shown.length === 0 ? (
          <EmptyState icon={<Receipt />} title="Rien ici" description={tab === 'a-encaisser' ? 'Aucune facture en attente de paiement.' : 'Aucun document dans cette liste.'} />
        ) : (
          <div className="divide-y">
            {shown.map(({ r, status, total, balance, client }) => (
              <Link key={r.id} href={`/factures/fiche?id=${r.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 hover:bg-muted/60 sm:grid-cols-[150px_1fr_110px_120px_130px]">
                <span className="font-mono text-[12.5px]">{r.number ?? <span className="text-muted-foreground">Brouillon</span>}<span className="block text-[11.5px] text-muted-foreground">{KIND_LABEL[r.kind]}</span></span>
                <span className="min-w-0 truncate">{client || <span className="text-muted-foreground">Sans client</span>}<span className="block truncate text-[12px] text-muted-foreground">{r.lines.map((l) => l.label).join(', ')}</span></span>
                <span className="hidden text-[12.5px] text-muted-foreground sm:block">{r.issuedAt ? fmtDate(r.issuedAt, 'd MMM yyyy') : '—'}</span>
                <span className="text-right font-mono">{money(r.kind === 'credit_note' ? -total : total)}{balance > 0 && balance !== total && <span className="block text-[11.5px] text-muted-foreground">reste {money(balance)}</span>}</span>
                <span className="col-span-2 sm:col-span-1 sm:text-right"><StatusPill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusPill></span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
