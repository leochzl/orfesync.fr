'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, FileText, Plus, Receipt, Wallet } from 'lucide-react';
import { checkContinuity } from '@orfesync/finance';
import { useTable, useWorkshop } from '@/lib/hooks';
import { KIND_LABEL, STATUS_LABEL, STATUS_TONE, daysLate, invoiceSummaries, isoDay, type DisplayStatus } from '@/lib/domain/invoices';
import { clientName } from '@/lib/domain/clients';
import { ListFooter, SortSelect, useRememberList } from '@/components/ui/list-tools';
import { Button } from '@/components/ui/button';
import { DataMenu } from '@/features/import/data-menu';
import { Card, EmptyState, KpiCard, PageHeader } from '@/components/ui/card';
import { FilterChips } from '@/components/ui/filter-chips';
import { NativeSelect } from '@/components/ui/input';
import { SearchInput, matches } from '@/components/ui/search-input';
import { StatusPill } from '@/components/metal';
import { useUrlParam } from '@/lib/url-state';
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
const TAB_TONE: Partial<Record<Tab, 'danger' | 'warning' | 'primary'>> = { 'a-encaisser': 'warning', retard: 'danger', brouillons: 'primary' };

const MATCH: Record<Tab, (s: DisplayStatus, kind: string) => boolean> = {
  'a-encaisser': (s) => s === 'unpaid' || s === 'partial' || s === 'overdue',
  retard: (s) => s === 'overdue',
  brouillons: (s) => s === 'draft',
  devis: (s, k) => k === 'quote' && s !== 'draft',
  payees: (s, k) => (s === 'paid' || s === 'credited') && k !== 'credit_note',
  avoirs: (s, k) => k === 'credit_note' && s !== 'draft',
  tout: () => true,
};

type Sort = 'recentes' | 'anciennes' | 'montant' | 'du' | 'echeance' | 'client';
const SORTS = [['recentes', 'Plus récentes'], ['anciennes', 'Plus anciennes'], ['echeance', 'Échéance'], ['du', 'Reste dû'], ['montant', 'Montant'], ['client', 'Client']] as const;
/** Date de rattachement d'un document (émission, ou création pour un brouillon). */
const dayOf = (r: { issuedAt?: string; createdAt: string }) => (r.issuedAt ?? r.createdAt).slice(0, 10);

function Invoices() {
  useRememberList('/factures');
  const router = useRouter();
  const params = useSearchParams();
  const [tabParam, setTab] = useUrlParam<Tab>('onglet', 'a-encaisser');
  const tab: Tab = MATCH[tabParam] ? tabParam : 'a-encaisser';
  const [month, setMonth] = useUrlParam<string>('mois', '');
  const [sort, setSort] = useUrlParam<Sort>('tri', 'recentes');
  const [q, setQ] = useState('');
  const w = useWorkshop();
  const invoices = useTable('invoices');
  const clients = useTable('clients');
  const today = isoDay();
  const byClient = useMemo(() => new Map(clients.map((c) => [c.id, clientName(c)])), [clients]);

  // Un seul passage (statut + reste dû de chaque document), indépendant de la recherche et des filtres.
  const rows = useMemo(() => {
    const sum = invoiceSummaries(invoices, w, today);
    return invoices
      .filter((r) => !r.deletedAt)
      .map((r) => {
        const s = sum.get(r.id)!;
        return { r, status: s.status, total: s.totalCents, paid: s.paidCents, balance: s.balanceCents, day: dayOf(r), client: r.clientSnapshot?.name ?? byClient.get(r.clientId ?? '') ?? '' };
      });
  }, [invoices, w, today, byClient]);
  const months = useMemo(() => [...new Set(rows.map((x) => x.day.slice(0, 7)))].sort().reverse(), [rows]);
  const inMonth = useMemo(() => (month ? rows.filter((x) => x.day.startsWith(month)) : rows), [rows, month]);
  const counts = useMemo(() => Object.fromEntries(TABS.map(([t]) => [t, inMonth.filter((x) => MATCH[t](x.status, x.r.kind)).length])) as Record<Tab, number>, [inMonth]);
  const allCounts = useMemo(() => ({ due: rows.filter((x) => MATCH['a-encaisser'](x.status, x.r.kind)).length, drafts: rows.filter((x) => x.status === 'draft').length }), [rows]);
  useEffect(() => {
    if (!params.get('onglet') && !params.get('mois') && allCounts.due === 0 && rows.length) router.replace(`/factures?onglet=${allCounts.drafts ? 'brouillons' : 'tout'}`);
  }, [allCounts, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = inMonth
    .filter((x) => MATCH[tab](x.status, x.r.kind))
    .filter((x) => !q || matches(`${x.r.number ?? ''} ${x.client} ${KIND_LABEL[x.r.kind]} ${x.r.lines.map((l) => l.label).join(' ')}`, q))
    .sort((a, b) => {
      switch (sort) {
        case 'anciennes': return a.day.localeCompare(b.day);
        case 'echeance': return (a.r.dueAt ?? '9999').localeCompare(b.r.dueAt ?? '9999') || b.day.localeCompare(a.day);
        case 'du': return b.balance - a.balance || b.day.localeCompare(a.day);
        case 'montant': return b.total - a.total || b.day.localeCompare(a.day);
        case 'client': return a.client.localeCompare(b.client, 'fr') || b.day.localeCompare(a.day);
        default: return b.day.localeCompare(a.day) || (b.r.number ?? '').localeCompare(a.r.number ?? '');
      }
    });

  const billing = (k: string) => k === 'invoice' || k === 'deposit';
  const due = rows.filter((x) => MATCH['a-encaisser'](x.status, x.r.kind)).reduce((s, x) => s + Math.max(0, x.balance), 0);
  const late = rows.filter((x) => x.status === 'overdue').reduce((s, x) => s + Math.max(0, x.balance), 0);
  // Totaux de la vue filtrée : avoirs en négatif, devis et brouillons à part (ils ne sont ni dus ni encaissés).
  const view = shown.reduce(
    (t, x) => {
      if (x.r.kind === 'quote' || x.status === 'draft' || x.status === 'cancelled') return { ...t, other: t.other + x.total };
      const sign = x.r.kind === 'credit_note' ? -1 : 1;
      return { total: t.total + sign * x.total, paid: t.paid + sign * x.paid, due: t.due + (billing(x.r.kind) ? Math.max(0, x.balance) : 0), other: t.other };
    },
    { total: 0, paid: 0, due: 0, other: 0 },
  );
  const continuity = useMemo(() => checkContinuity(invoices.filter((r) => !r.deletedAt && r.number).map((r) => r.number!)), [invoices]);
  const filtered = !!(q || month);
  const clear = () => { setQ(''); setMonth(''); };

  return (
    <div className="min-w-0">
      <PageHeader title="Factures" description="Devis, factures, acomptes et avoirs."
        actions={<>
          <DataMenu entity="invoices" />
          <Button asChild variant="outline"><Link href="/factures/fiche?nouveau=1&type=quote"><FileText />Nouveau devis</Link></Button>
          <Button asChild><Link href="/factures/fiche?nouveau=1"><Plus />Nouvelle facture</Link></Button>
        </>} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Link href="/factures?onglet=a-encaisser" className="block" aria-label="Voir les documents à encaisser">
          <KpiCard icon={<Wallet />} label="À encaisser" value={money(due)} hint={`${allCounts.due} document(s)`} />
        </Link>
        <Link href="/factures?onglet=retard" className="block" aria-label="Voir les factures en retard">
          <KpiCard icon={<Receipt />} label="En retard" value={money(late)} hint={`${rows.filter((x) => x.status === 'overdue').length} facture(s)`} tone={late ? 'danger' : undefined} />
        </Link>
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
      <Card>
        <div className="grid gap-3 border-b p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput className="w-full sm:max-w-sm" value={q} onChange={setQ} placeholder="Numéro, client, désignation…" />
            <NativeSelect className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="">Toutes les dates</option>
              {months.map((m) => <option key={m} value={m}>{fmtDate(`${m}-01`, 'MMMM yyyy')}</option>)}
            </NativeSelect>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterChips<Tab> label="Statut" value={tab} onChange={setTab} options={TABS.map(([t, label]) => ({ value: t, label, count: t === 'tout' ? inMonth.length : counts[t], tone: TAB_TONE[t] }))} />
            <SortSelect value={sort} onChange={setSort} options={SORTS} />
          </div>
        </div>
        {shown.length === 0 ? (
          filtered ? (
            <EmptyState icon={<Receipt />} title={q ? 'Aucun résultat' : 'Rien dans ce filtre'} description={month ? `Aucun document dans cette liste pour ${fmtDate(`${month}-01`, 'MMMM yyyy')}.` : undefined} action={<Button variant="outline" onClick={clear}>Effacer les filtres</Button>} />
          ) : rows.length === 0 ? (
            <EmptyState icon={<Receipt />} title="Aucun document" description="Devis, factures, acomptes et avoirs : numérotés à l’émission, figés ensuite, avec les mentions de votre statut."
              action={<Button asChild variant="outline"><Link href="/factures/fiche?nouveau=1"><Plus />Première facture</Link></Button>} />
          ) : (
            <EmptyState icon={<Receipt />} title="Rien ici" description={tab === 'a-encaisser' ? 'Aucune facture en attente de paiement.' : tab === 'retard' ? 'Aucune facture en retard.' : 'Aucun document dans cette liste.'} />
          )
        ) : (
          <>
            <div className="divide-y">
              {shown.map(({ r, status, total, balance, client }) => {
                const lateDays = status === 'overdue' ? daysLate(r.dueAt, today) : 0;
                return (
                  <Link key={r.id} href={`/factures/fiche?id=${r.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 hover:bg-muted/60 sm:grid-cols-[150px_1fr_110px_120px_130px]">
                    <span className="col-start-1 row-start-1 font-mono text-[12.5px] sm:col-start-auto sm:row-start-auto">{r.number ?? <span className="text-muted-foreground">Brouillon</span>}<span className="block font-sans text-[11.5px] text-muted-foreground">{KIND_LABEL[r.kind]}<span className="sm:hidden"> · {r.issuedAt ? fmtDate(r.issuedAt, 'd MMM yyyy') : fmtDate(r.createdAt, 'd MMM')}</span></span></span>
                    <span className="col-span-2 row-start-2 min-w-0 truncate sm:col-span-1 sm:row-start-auto">{client || <span className="text-muted-foreground">Sans client</span>}<span className="block truncate text-[12px] text-muted-foreground">{r.lines.map((l) => l.label).join(', ')}</span></span>
                    <span className="hidden text-[12.5px] text-muted-foreground sm:block">
                      {r.issuedAt ? fmtDate(r.issuedAt, 'd MMM yyyy') : '—'}
                      {r.dueAt && billing(r.kind) && balance > 0 && <span className={cn('block text-[11.5px]', lateDays && 'font-medium text-danger')}>{lateDays ? `${lateDays} j de retard` : `échéance ${fmtDate(r.dueAt, 'd MMM')}`}</span>}
                    </span>
                    <span className="col-start-2 row-start-1 text-right font-mono sm:col-start-auto sm:row-start-auto">{money(r.kind === 'credit_note' ? -total : total)}{balance > 0 && balance !== total && <span className="block text-[11.5px] text-muted-foreground">reste {money(balance)}</span>}</span>
                    <span className="col-span-2 row-start-3 sm:col-span-1 sm:row-start-auto sm:text-right">
                      <StatusPill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusPill>
                      {lateDays > 0 && <span className="ml-2 text-[11.5px] font-medium text-danger sm:hidden">{lateDays} j</span>}
                    </span>
                  </Link>
                );
              })}
            </div>
            <ListFooter>
              <span>{shown.length} document{shown.length > 1 ? 's' : ''}{month ? ` · ${fmtDate(`${month}-01`, 'MMMM yyyy')}` : ''}</span>
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {view.total !== 0 && <span>Facturé : <b className="font-mono text-foreground">{money(view.total)}</b></span>}
                {view.paid !== 0 && <span>Encaissé : <b className="font-mono text-foreground">{money(view.paid)}</b></span>}
                {view.due > 0 && <span>Reste dû : <b className="font-mono text-danger">{money(view.due)}</b></span>}
                {view.other > 0 && <span>{tab === 'devis' ? 'Devis' : 'Devis et brouillons'} : <b className="font-mono text-foreground">{money(view.other)}</b></span>}
              </span>
            </ListFooter>
          </>
        )}
      </Card>
    </div>
  );
}
