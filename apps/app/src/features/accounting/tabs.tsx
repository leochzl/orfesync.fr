'use client';
import { DataMenu } from '@/features/import/data-menu';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, Download, FileSpreadsheet, Plus, Receipt, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { PAYMENT_METHOD_LABELS, checkContinuity, formatEuros, periodsFor, type ThresholdLevel } from '@orfesync/finance';
import type { Expense } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { EXPENSE_CATEGORY_LABEL, declaration, invoicesCsv, purchases, purchasesCsv, recettes, recettesCsv, thresholds } from '@/lib/domain/accounting';
import { KIND_LABEL, METHOD_LABEL, isoDay } from '@/lib/domain/invoices';
import { saveWorkshop } from '@/lib/domain/workshop';
import { collectedForPartners } from '@/lib/domain/stand';
import { downloadText } from '@/lib/download';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, Progress } from '@/components/ui/card';
import { Checkbox, Field, NativeSelect } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { BlobImage } from '@/components/photo-picker';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { ExpenseDialog } from './expense-dialog';
import { cn, fmtDate, money } from '@/lib/utils';

/** Recalcule quand une table comptable change. */
function useBooksVersion() {
  const a = useTable('invoices');
  const b = useTable('posSales');
  const c = useTable('purchases');
  const d = useTable('expenses');
  const e = useTable('counterparties');
  return [a, b, c, d, e] as const;
}

const NATURE = { sale: 'Vente', service: 'Prestation', mixed: 'Mixte' } as const;

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="grid gap-1 border border-warning/40 bg-warning-soft p-3 text-[13px]">
      {items.map((w) => <p key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{w}</p>)}
    </div>
  );
}

// ------------------------------------------------------------------ filtres communs (docs/13_ERGONOMIE.md §2)
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

/** Mois de l'année (`?mois=03`), vide = toute l'année. Partagé par Recettes et Dépenses : on garde la période en changeant d'onglet. */
function MonthSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <NativeSelect aria-label="Période" value={value} onChange={(e) => onChange(e.target.value)} className="w-auto min-w-36">
      <option value="">Toute l’année</option>
      {MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
    </NativeSelect>
  );
}

/** Ligne « n résultats · total » sous les filtres, avec « Effacer les filtres » quand un filtre est actif. */
function ViewFooter({ count, noun, totalCents, filtered, onClear }: { count: number; noun: [string, string]; totalCents: number; filtered: boolean; onClear: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-4 py-2 text-[12.5px] sm:px-5 text-muted-foreground">
      <span>{count} {count > 1 ? noun[1] : noun[0]}{filtered ? ' dans cette vue' : ''}</span>
      <span className="ml-auto font-mono text-[13.5px] font-semibold text-foreground">{money(totalCents)}</span>
      {filtered && <button type="button" onClick={onClear} className="text-primary-strong hover:underline pointer-coarse:min-h-11">Effacer les filtres</button>}
    </div>
  );
}

// ------------------------------------------------------------------ livre des recettes
type NatureFilter = 'tout' | 'ventes' | 'prestations';

export function RecettesTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const book = useMemo(() => recettes(db(), year, w), [year, w, ...v]); // eslint-disable-line react-hooks/exhaustive-deps
  const invoices = v[0];
  const byNumber = useMemo(() => new Map(invoices.filter((i) => i.number).map((i) => [i.number!, i.id])), [invoices]);
  const [month, setMonth] = useUrlParam<string>('mois', '');
  const [nature, setNature] = useUrlParam<NatureFilter>('nature', 'tout');
  const [method, setMethod] = useUrlParam<string>('mode', '');
  const [q, setQ] = useState('');
  const inMonth = useMemo(() => (month ? book.rows.filter((r) => r.date.slice(5, 7) === month) : book.rows), [book.rows, month]);
  const counts = useMemo(() => ({
    tout: inMonth.length,
    ventes: inMonth.filter((r) => r.nature !== 'service').length,
    prestations: inMonth.filter((r) => r.nature !== 'sale').length,
  }), [inMonth]);
  const methods = useMemo(() => [...new Set(book.rows.map((r) => r.method))], [book.rows]);
  const shown = useMemo(() => inMonth.filter((r) =>
    (nature === 'tout' || (nature === 'ventes' ? r.nature !== 'service' : r.nature !== 'sale')) &&
    (!method || r.method === method) &&
    (!q.trim() || matches(`${r.ref} ${r.client ?? ''} ${r.source === 'pos' ? 'ticket caisse' : ''}`, q))), [inMonth, nature, method, q]);
  const filtered = !!month || nature !== 'tout' || !!method || !!q.trim();
  const clear = () => { setMonth(''); setNature('tout'); setMethod(''); setQ(''); };
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={`Encaissé ${year}`} value={money(book.totalCents)} />
        <Stat label="Dont ventes de bijoux" value={money(book.salesCents)} />
        <Stat label="Dont prestations" value={money(book.servicesCents)} />
      </div>
      <Card>
        <CardHeader title={`Livre des recettes ${year}`} description="Encaissements dans l’ordre chronologique : paiements de factures et d’acomptes, remboursements d’avoirs, tickets de caisse." />
        {book.rows.length === 0 ? (
          <EmptyState icon={<Receipt />} title="Aucun encaissement" description="Enregistrez les paiements sur vos factures ou vendez en caisse : ils apparaissent ici, dans l’ordre." />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-t px-3 py-3 sm:px-5">
              <FilterChips label="Nature" value={nature} onChange={setNature} options={[
                { value: 'tout', label: 'Tout', count: counts.tout },
                { value: 'ventes', label: 'Ventes', count: counts.ventes },
                { value: 'prestations', label: 'Prestations', count: counts.prestations },
              ]} />
              <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
                <MonthSelect value={month} onChange={setMonth} />
                <NativeSelect aria-label="Mode de paiement" value={method} onChange={(e) => setMethod(e.target.value)} className="w-auto">
                  <option value="">Tous les modes</option>
                  {methods.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                </NativeSelect>
                <SearchInput value={q} onChange={setQ} placeholder="Référence, client…" className="min-w-40 flex-1 sm:w-52 sm:flex-none" />
              </div>
            </div>
            {shown.length === 0 ? (
              <EmptyState title="Rien dans ce filtre" action={<Button size="sm" variant="outline" onClick={clear}>Effacer les filtres</Button>} />
            ) : (
              <>
              {/* Téléphone : lignes compactes (une facture s'ouvre d'un toucher) */}
              <ul className="divide-y border-t md:hidden">
                {shown.map((r, i) => {
                  const id = r.source === 'invoice' ? byNumber.get(r.ref) : undefined;
                  const body = (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{r.client || (r.source === 'pos' ? 'Ticket de caisse' : r.ref)}</p>
                        <p className="truncate text-[12.5px] text-muted-foreground">{fmtDate(r.date, 'dd/MM/yyyy')} · <span className="font-mono">{r.ref}</span></p>
                        <p className="truncate text-[12.5px] text-muted-foreground">{NATURE[r.nature]} · {PAYMENT_METHOD_LABELS[r.method]}</p>
                      </div>
                      <p className={cn('shrink-0 text-right font-mono tabular-nums', r.amountCents < 0 && 'text-danger')}>{money(r.amountCents)}</p>
                    </>
                  );
                  return (
                    <li key={`${r.ref}-${i}`}>
                      {id
                        ? <Link href={`/factures/fiche?id=${id}`} className="flex items-start gap-3 px-4 py-2.5 active:bg-muted/60">{body}</Link>
                        : <div className="flex items-start gap-3 px-4 py-2.5">{body}</div>}
                    </li>
                  );
                })}
              </ul>
              {/* iPad et ordinateur : tableau */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-[13.5px]">
                  <thead><tr className="border-y bg-muted/40 text-left text-[12px] text-muted-foreground"><th className="px-4 py-2 font-medium">Date</th><th className="px-2 font-medium">Référence</th><th className="px-2 font-medium">Client</th><th className="px-2 font-medium">Nature</th><th className="px-2 font-medium">Mode</th><th className="px-4 text-right font-medium">Montant</th></tr></thead>
                  <tbody className="divide-y">
                    {shown.map((r, i) => {
                      const id = r.source === 'invoice' ? byNumber.get(r.ref) : undefined;
                      return (
                        <tr key={`${r.ref}-${i}`}>
                          <td className="px-4 py-2 whitespace-nowrap">{fmtDate(r.date, 'dd/MM/yyyy')}</td>
                          <td className="px-2 font-mono text-[12.5px]">{id ? <Link className="hover:underline" href={`/factures/fiche?id=${id}`}>{r.ref}</Link> : r.ref}</td>
                          <td className="max-w-48 truncate px-2">{r.client || (r.source === 'pos' ? 'Ticket de caisse' : '')}</td>
                          <td className="px-2">{NATURE[r.nature]}</td>
                          <td className="px-2">{PAYMENT_METHOD_LABELS[r.method]}</td>
                          <td className={cn('whitespace-nowrap px-4 text-right font-mono tabular-nums', r.amountCents < 0 && 'text-danger')}>{money(r.amountCents)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}
            <ViewFooter count={shown.length} noun={['encaissement', 'encaissements']} totalCents={shown.reduce((n, r) => n + r.amountCents, 0)} filtered={filtered} onClear={clear} />
          </>
        )}
      </Card>
      <CollectedForPartners year={year} />
    </div>
  );
}

/** Stand partagé : ventes encaissées pour le compte de partenaires, hors recettes (docs/14_STAND_PARTAGE.md §6). */
function CollectedForPartners({ year }: { year: number }) {
  const sales = useTable('posSales');
  const fairs = useTable('fairs');
  const rows = useMemo(() => collectedForPartners(db(), year), [year, sales, fairs]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows.length) return null;
  return (
    <Card>
      <CardHeader title="Encaissé pour le compte de partenaires" description="Ventes de vos partenaires de stand passées par votre caisse : elles ne sont pas vos recettes et ne figurent ni au livre ci-dessus ni dans vos déclarations. À faire valider par votre experte-comptable." />
      <div className="divide-y border-t">
        {rows.map((r) => (
          <div key={`${r.fairId}-${r.partnerName}`} className="flex items-center gap-3 px-5 py-2 text-[13.5px]">
            <Link className="min-w-0 flex-1 truncate hover:underline" href={`/salons/fiche?id=${r.fairId}`}>{r.fairName}</Link>
            <span className="truncate text-muted-foreground">{r.partnerName} ({r.count})</span>
            <span className="w-24 text-right font-mono">{money(r.cents)}</span>
          </div>
        ))}
      </div>
      <ViewFooter count={rows.length} noun={['ligne', 'lignes']} totalCents={rows.reduce((n, r) => n + r.cents, 0)} filtered={false} onClear={() => {}} />
    </Card>
  );
}

// ------------------------------------------------------------------ dépenses et registre des achats
type ExpenseSort = 'date' | 'montant' | 'fournisseur';
type ReceiptFilter = 'tout' | 'sans-justificatif';

export function DepensesTab({ year }: { year: number }) {
  const v = useBooksVersion();
  const expenses = v[3];
  const params = useSearchParams();
  const router = useRouter();
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  // « Nouveau › Dépense » et ⌘K arrivent avec ?nouveau=1 : on ouvre la saisie puis on retire le paramètre.
  useEffect(() => {
    if (params.get('nouveau') !== '1') return;
    setEditing('new');
    const next = new URLSearchParams(params.toString());
    next.delete('nouveau');
    router.replace(`/compta?${next}`, { scroll: false });
  }, [params, router]);
  const [month, setMonth] = useUrlParam<string>('mois', '');
  const [category, setCategory] = useUrlParam<string>('categorie', '');
  const [receipt, setReceipt] = useUrlParam<ReceiptFilter>('justificatif', 'tout');
  const [sort, setSort] = useUrlParam<ExpenseSort>('tri', 'date');
  const [q, setQ] = useState('');
  const register = useMemo(() => purchases(db(), year), [year, ...v]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = useMemo(() => expenses.filter((e) => e.date.startsWith(String(year))), [expenses, year]);
  const inMonth = useMemo(() => (month ? mine.filter((e) => e.date.slice(5, 7) === month) : mine), [mine, month]);
  const byCategory = useMemo(() => {
    const m = new Map<Expense['category'], number>();
    for (const e of inMonth) m.set(e.category, (m.get(e.category) ?? 0) + e.amountCents);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [inMonth]);
  const noReceipt = useMemo(() => inMonth.filter((e) => !e.receiptBlobId && (!category || e.category === category)).length, [inMonth, category]);
  const shown = useMemo(() => {
    const rows = inMonth.filter((e) =>
      (!category || e.category === category) &&
      (receipt === 'tout' || !e.receiptBlobId) &&
      (!q.trim() || matches(`${e.supplier} ${e.label} ${EXPENSE_CATEGORY_LABEL[e.category]}`, q)));
    return rows.sort(sort === 'montant' ? (a, b) => b.amountCents - a.amountCents : sort === 'fournisseur' ? (a, b) => a.supplier.localeCompare(b.supplier, 'fr') || b.date.localeCompare(a.date) : (a, b) => b.date.localeCompare(a.date));
  }, [inMonth, category, receipt, q, sort]);
  const filtered = !!month || !!category || receipt !== 'tout' || !!q.trim();
  const clear = () => { setMonth(''); setCategory(''); setReceipt('tout'); setQ(''); };
  const registerRows = useMemo(() => (month ? register.rows.filter((r) => r.date.slice(5, 7) === month) : register.rows), [register.rows, month]);
  const totalOf = (xs: { amountCents: number }[]) => xs.reduce((n, x) => n + x.amountCents, 0);

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="min-w-0">
          <CardHeader title={`Dépenses ${year}`} description="Fournitures, outillage, salons, garantie, envois… avec le justificatif photographié." action={<div className="flex gap-2"><DataMenu entity="expenses" label={false} /><Button size="sm" onClick={() => setEditing('new')}><Plus />Dépense</Button></div>} />
          {mine.length === 0 ? (
            <EmptyState icon={<Wallet />} title="Aucune dépense saisie" description="Photographiez le ticket à l’achat : la dépense et son justificatif sont prêts pour l’experte-comptable. Les achats de métal et les rachats (Achats & récupérations) sont déjà repris dans le registre ci-dessous." action={<Button size="sm" onClick={() => setEditing('new')}><Plus />Saisir une dépense</Button>} />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-t px-3 py-3 sm:px-5">
                <FilterChips label="Justificatif" value={receipt} onChange={setReceipt} options={[
                  { value: 'tout', label: 'Toutes', count: inMonth.filter((e) => !category || e.category === category).length },
                  { value: 'sans-justificatif', label: 'Sans justificatif', count: noReceipt, tone: 'warning' },
                ]} />
                <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
                  <MonthSelect value={month} onChange={setMonth} />
                  <NativeSelect aria-label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto">
                    <option value="">Toutes catégories</option>
                    {(Object.keys(EXPENSE_CATEGORY_LABEL) as Expense['category'][]).map((k) => <option key={k} value={k}>{EXPENSE_CATEGORY_LABEL[k]}</option>)}
                  </NativeSelect>
                  <NativeSelect aria-label="Trier par" value={sort} onChange={(e) => setSort(e.target.value as ExpenseSort)} className="w-auto">
                    <option value="date">Plus récentes</option>
                    <option value="montant">Montant</option>
                    <option value="fournisseur">Fournisseur</option>
                  </NativeSelect>
                  <SearchInput value={q} onChange={setQ} placeholder="Fournisseur, libellé…" className="min-w-40 flex-1 sm:w-48 sm:flex-none" />
                </div>
              </div>
              {shown.length === 0 ? (
                <EmptyState title="Rien dans ce filtre" action={<Button size="sm" variant="outline" onClick={clear}>Effacer les filtres</Button>} />
              ) : (
                <div className="divide-y border-t">
                  {shown.map((e) => (
                    <button key={e.id} type="button" onClick={() => setEditing(e)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[14px] sm:px-5 hover:bg-muted/60 pointer-coarse:min-h-12">
                      <span className="w-12 shrink-0 text-[12.5px] text-muted-foreground">{fmtDate(e.date, 'dd/MM')}</span>
                      <span className="min-w-0 flex-1 truncate">{e.label}<span className="block truncate text-[12px] text-muted-foreground">{e.supplier} · {EXPENSE_CATEGORY_LABEL[e.category]} · {METHOD_LABEL[e.method]}</span></span>
                      {e.receiptBlobId ? <BlobImage id={e.receiptBlobId} thumb className="size-8 shrink-0 border object-cover" /> : <span className="shrink-0 text-[11.5px] text-[oklch(0.5_0.12_65)]">sans justificatif</span>}
                      <span className="shrink-0 font-mono">{money(e.amountCents)}</span>
                    </button>
                  ))}
                </div>
              )}
              <ViewFooter count={shown.length} noun={['dépense', 'dépenses']} totalCents={totalOf(shown)} filtered={filtered} onClear={clear} />
            </>
          )}
        </Card>
        <Card>
          <CardHeader title="Par catégorie" description={month ? MONTHS[Number(month) - 1] : `Année ${year}`} />
          <CardBody className="grid gap-0.5 text-[13.5px]">
            {byCategory.length === 0 && <p className="text-muted-foreground">Aucune dépense sur la période.</p>}
            {/* Un clic filtre la liste sur la catégorie (et un second l'enlève). */}
            {byCategory.map(([k, c]) => (
              <button key={k} type="button" aria-pressed={category === k} onClick={() => setCategory(category === k ? '' : k)} className={cn('-mx-2 flex justify-between gap-2 px-2 py-1 text-left hover:bg-muted/60 pointer-coarse:min-h-11 pointer-coarse:items-center', category === k && 'bg-primary-soft font-medium text-primary-strong')}>
                <span className={cn(category !== k && 'text-muted-foreground')}>{EXPENSE_CATEGORY_LABEL[k]}</span><span className="font-mono">{money(c)}</span>
              </button>
            ))}
            {byCategory.length > 1 && <div className="mt-1 flex justify-between border-t pt-1.5 font-medium"><span>Total</span><span className="font-mono">{money(totalOf(inMonth))}</span></div>}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title={`Registre des achats ${year}${month ? ` · ${(MONTHS[Number(month) - 1] ?? '').toLowerCase()}` : ''}`} description="Achats de matière (fournisseurs, rachats à des particuliers) et dépenses saisies, par date." action={<span className="font-mono text-[14px] font-semibold">{money(month ? totalOf(registerRows) : register.totalCents)}</span>} />
        {registerRows.length === 0 ? (
          <p className="px-5 pb-5 text-[13.5px] text-muted-foreground">Aucun achat sur la période.</p>
        ) : (
          <>
          {/* Téléphone : lignes compactes */}
          <ul className="divide-y border-t md:hidden">
            {registerRows.map((r, i) => (
              <li key={i} className="flex items-start gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.supplier}</p>
                  <p className="truncate text-[12.5px] text-muted-foreground">{fmtDate(r.date, 'dd/MM/yyyy')} · {r.label}</p>
                  <p className="truncate text-[12.5px] text-muted-foreground">{PAYMENT_METHOD_LABELS[r.method]}{r.docRef ? <> · <span className="font-mono">{r.docRef}</span></> : null}</p>
                </div>
                <p className="shrink-0 text-right font-mono tabular-nums">{money(r.amountCents)}</p>
              </li>
            ))}
          </ul>
          {/* iPad et ordinateur : tableau */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-[13.5px]">
              <thead><tr className="border-y bg-muted/40 text-left text-[12px] text-muted-foreground"><th className="px-4 py-2 font-medium">Date</th><th className="px-2 font-medium">Fournisseur</th><th className="px-2 font-medium">Libellé</th><th className="px-2 font-medium">Mode</th><th className="px-2 font-medium">Pièce</th><th className="px-4 text-right font-medium">Montant</th></tr></thead>
              <tbody className="divide-y">
                {registerRows.map((r, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2 whitespace-nowrap">{fmtDate(r.date, 'dd/MM/yyyy')}</td>
                    <td className="max-w-40 truncate px-2">{r.supplier}</td>
                    <td className="max-w-64 truncate px-2">{r.label}</td>
                    <td className="px-2">{PAYMENT_METHOD_LABELS[r.method]}</td>
                    <td className="px-2 font-mono text-[12px]">{r.docRef ?? ''}</td>
                    <td className="whitespace-nowrap px-4 text-right font-mono tabular-nums">{money(r.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
      <ExpenseDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} expense={editing && editing !== 'new' ? editing : undefined} />
    </div>
  );
}

// ------------------------------------------------------------------ URSSAF
export function UrssafTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const periods = useMemo(() => periodsFor(year, w.urssafFrequency), [year, w.urssafFrequency]);
  const today = isoDay();
  const defaultIdx = Math.max(0, periods.findIndex((p) => p.to < today && p.deadline >= today) >= 0 ? periods.findIndex((p) => p.to < today && p.deadline >= today) : periods.filter((p) => p.from <= today).length - 1);
  const [idx, setIdx] = useState(defaultIdx);
  const period = periods[Math.min(idx, periods.length - 1)]!;
  const d = useMemo(() => declaration(db(), period, w), [period, w, ...v]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid gap-4">
      {w.statut !== 'micro' && (
        <Warnings items={['Votre statut (Réglages › Atelier) n’est pas « micro-entreprise » : cette estimation ne s’applique pas à votre cas. Voyez votre experte-comptable.']} />
      )}
      <Card>
        <CardBody className="grid gap-3 pt-5 sm:grid-cols-[220px_1fr] sm:items-end">
          <Field label={w.urssafFrequency === 'monthly' ? 'Mois' : 'Trimestre'}>
            <NativeSelect value={String(Math.min(idx, periods.length - 1))} onChange={(e) => setIdx(Number(e.target.value))}>
              {periods.map((p, i) => <option key={p.from} value={i}>{p.label}</option>)}
            </NativeSelect>
          </Field>
          <p className="text-[13.5px] text-muted-foreground">Du {fmtDate(period.from)} au {fmtDate(period.to)} · à déclarer et payer avant le <span className="font-medium text-foreground">{fmtDate(period.deadline)}</span> (date à vérifier sur votre espace URSSAF). Fréquence et versement libératoire : Réglages › Mes prix.</p>
        </CardBody>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Chiffre d’affaires à déclarer" description="Encaissé sur la période, hors taxes, arrondi à l’euro." />
          <CardBody className="grid gap-3">
            <Big label="Ventes de marchandises (BIC)" value={`${d.toDeclare.salesEuros.toLocaleString('fr-FR')} €`} sub={money(d.salesCents)} />
            <Big label="Prestations de services artisanales (BIC)" value={`${d.toDeclare.servicesEuros.toLocaleString('fr-FR')} €`} sub={money(d.servicesCents)} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Cotisations estimées" description={`Taux en vigueur au ${fmtDate(d.rates.paramsValidFrom)}, connus au ${d.rates.knownAt}.`} />
          <CardBody className="grid gap-1.5 text-[14px]">
            <Row label={`Ventes — ${pct(d.rates.salesPct)}`} value={money(d.contributionsCents.sales)} />
            <Row label={`Prestations — ${pct(d.rates.servicesPct)}`} value={money(d.contributionsCents.services)} />
            <Row label={`Formation professionnelle — ${pct(d.rates.cfpPct)}`} value={money(d.contributionsCents.cfp)} />
            {w.liberatoire && <Row label={`Versement libératoire — ${pct(d.rates.liberatoireSalesPct)} / ${pct(d.rates.liberatoireServicesPct)}`} value={money(d.contributionsCents.liberatoire)} />}
            <div className="mt-1 flex justify-between border-t pt-2 text-[16px] font-semibold"><span>Total estimé</span><span className="font-mono">{money(d.totalCents)}</span></div>
          </CardBody>
        </Card>
      </div>
      <Warnings items={d.warnings} />
      <Card>
        <CardHeader title="ACRE" description="Réduction de cotisations les premiers mois d’activité, selon votre date de début. À vérifier sur votre espace URSSAF." />
        <CardBody className="grid gap-3 sm:grid-cols-[auto_220px] sm:items-end">
          <Checkbox checked={!!w.acre} onChange={(e) => saveWorkshop(db(), { acre: e.target.checked })} label="Je bénéficie de l’ACRE sur cette période" />
          <Field label="Début d’activité"><DateInput value={w.activityStart ?? ''} onValueChange={(v) => saveWorkshop(db(), { activityStart: v || undefined })} /></Field>
        </CardBody>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ seuils
const LEVEL_TONE: Record<ThresholdLevel, 'primary' | 'warning' | 'danger'> = { ok: 'primary', near: 'warning', exceeded: 'danger', exceeded_major: 'danger' };

export function SeuilsTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const { ca, status } = useMemo(() => thresholds(db(), year, w), [year, w, ...v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader title={`Chiffre d’affaires encaissé ${year}`} description={`Hors taxes, au ${fmtDate(String(year) === isoDay().slice(0, 4) ? isoDay() : `${year}-12-31`)}.`} />
        <CardBody className="grid gap-3 sm:grid-cols-3">
          <Big label="Total" value={money(ca.totalCents)} />
          <Big label="Ventes" value={money(ca.salesCents)} />
          <Big label="Prestations" value={money(ca.servicesCents)} />
        </CardBody>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {status.checks.map((c) => (
          <Card key={c.code}>
            <CardBody className="grid gap-2 pt-5">
              <p className="font-medium">{c.label}</p>
              <Progress value={c.ratioPct} tone={LEVEL_TONE[c.level] === 'primary' ? 'primary' : LEVEL_TONE[c.level]} />
              <p className="flex justify-between text-[13px] text-muted-foreground"><span className="font-mono">{formatEuros(c.amountCents)}</span><span>seuil {formatEuros(c.limitCents)}{c.majorLimitCents ? ` · majoré ${formatEuros(c.majorLimitCents)}` : ''}</span></p>
              <p className={cn('text-[13px]', c.level !== 'ok' && 'font-medium text-danger', c.level === 'near' && 'text-foreground')}>{c.message}</p>
            </CardBody>
          </Card>
        ))}
      </div>
      <Warnings items={status.warnings} />
    </div>
  );
}

// ------------------------------------------------------------------ exports
export function ExportsTab({ year }: { year: number }) {
  const w = useWorkshop();
  const v = useBooksVersion();
  const invoices = v[0];
  const continuity = useMemo(() => checkContinuity(invoices.filter((r) => !r.deletedAt && r.number).map((r) => r.number!)), [invoices]);
  const file = (name: string, csv: string) => {
    downloadText(name, csv);
    toast.success('Fichier téléchargé');
  };
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader title="Pour votre experte-comptable" icon={<FileSpreadsheet />} description="Fichiers CSV (séparateur « ; », virgule décimale) qui s’ouvrent dans un tableur." />
        <CardBody className="grid gap-2 sm:grid-cols-3">
          <Button variant="outline" onClick={() => file(`recettes-${year}.csv`, recettesCsv(db(), year, w))}><Download />Livre des recettes {year}</Button>
          <Button variant="outline" onClick={() => file(`achats-${year}.csv`, purchasesCsv(db(), year))}><Download />Registre des achats {year}</Button>
          <Button variant="outline" onClick={() => file(`factures-${year}.csv`, invoicesCsv(db(), year, w))}><Download />Factures et avoirs {year}</Button>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Contrôle de la numérotation" description="Factures, avoirs, acomptes et devis : numéros continus par série d’appareil et par année." />
        <CardBody className="text-[13.5px]">
          {continuity.ok ? (
            <p className="text-success">Aucun trou ni doublon détecté sur cet appareil.</p>
          ) : (
            <div className="grid gap-1">
              {continuity.issues.map((i) => (
                <p key={`${i.kind}${i.series}${i.year}`}>{KIND_LABEL[i.kind]} — série {i.series}, {i.year} : {i.missing.length ? `absents ${i.missing.join(', ')}` : ''} {i.duplicates.length ? `doublons ${i.duplicates.join(', ')}` : ''}</p>
              ))}
              {continuity.invalid.length > 0 && <p>Numéros illisibles : {continuity.invalid.join(', ')}</p>}
              <p className="text-muted-foreground">Un autre appareil n’est peut-être pas encore synchronisé.</p>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ petits blocs
const pct = (n: number) => `${String(Math.round(n * 100) / 100).replace('.', ',')} %`;
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><span className="text-muted-foreground">{label}</span><span className="font-mono">{value}</span></div>;
}
function Big({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="border p-3">
      <p className="text-[12.5px] text-muted-foreground">{label}</p>
      <p className="font-mono text-[22px] font-semibold tabular-nums">{value}</p>
      {sub && <p className="text-[11.5px] text-muted-foreground">exact : {sub}</p>}
    </div>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <p className="text-[12.5px] text-muted-foreground">{label}</p>
      <p className="font-mono text-[22px] font-semibold tabular-nums">{value}</p>
    </Card>
  );
}
