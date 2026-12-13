'use client';
/**
 * Ma compta › Relevé (docs/12_RELEVE_BANCAIRE.md) : importer le relevé du compte pro (CSV ou OFX, lu sur l'appareil),
 * puis traiter chaque opération : encaissement d'une facture, versement d'une plateforme ou d'un terminal, dépense ou
 * achat déjà saisis, nouvelle dépense, ou opération personnelle à ignorer.
 */
import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, FileUp, Landmark, Loader2, MoreHorizontal, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { parseBankStatement, type BankProposal } from '@orfesync/finance';
import type { BankLine, Expense } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/domain/accounting';
import { openStandStatements } from '@/lib/domain/stand';
import { applyProposal, ignoreLine, importStatement, linkExpense, linkInvoice, liveBankLines, matchContext, proposals, undoLine } from '@/lib/domain/bank';
import { BANK_GUIDES, bankGuide } from '@/lib/domain/bank-guides';
import { saveWorkshop } from '@/lib/domain/workshop';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, EmptyState } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/input';
import { Dialog, DialogContent, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/overlay';
import { StatusPill } from '@/components/metal';
import { confirmDialog } from '@/components/ui/confirm';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { ExpenseDialog } from './expense-dialog';
import { cn, fmtDate, money } from '@/lib/utils';

async function readStatement(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  const text = new TextDecoder('utf-8').decode(buf);
  return text.includes('�') || /\.(ofx|qfx)$/i.test(f.name) ? new TextDecoder('windows-1252').decode(buf) : text;
}

const DONE_LABEL: Record<NonNullable<BankLine['matchKind']>, string> = {
  invoice: 'Paiement de facture',
  expense: 'Dépense',
  purchase: 'Achat de matière',
  eshop_payout: 'Versement boutique en ligne',
  card_payout: 'Versement des ventes par carte',
  stand_payout: 'Reversement stand partagé',
  stand_refund: 'Remboursement stand partagé',
  urssaf: 'Cotisations URSSAF',
  personal: 'Personnel ou virement interne',
  other: 'Ignorée',
};

/** Vue de la liste, gardée dans l'adresse (`?statut=`) : le lien « Classer n opérations » de Ma journée arrive sur « À traiter ». */
type Filter = 'a-traiter' | 'rapprochees' | 'ignorees' | 'tout';
const FILTER_STATUS: Record<Filter, BankLine['status'] | null> = { 'a-traiter': 'new', rapprochees: 'matched', ignorees: 'ignored', tout: null };

export function BankTab({ year }: { year: number }) {
  const w = useWorkshop();
  const all = useTable('bankLines');
  const invoices = useTable('invoices');
  const expenses = useTable('expenses');
  const purchases = useTable('purchases');
  const [filter, setFilter] = useUrlParam<Filter>('statut', 'a-traiter');
  const [q, setQ] = useState('');
  const [expenseFor, setExpenseFor] = useState<{ line: BankLine; initial: Partial<Expense> } | null>(null);
  const [invoiceFor, setInvoiceFor] = useState<BankLine | null>(null);

  // Lecture « vivante » : une opération rapprochée d'une dépense supprimée depuis revient « à traiter ».
  const lines = useMemo(() => liveBankLines(db(), all.filter((l) => l.date.startsWith(String(year)))).sort((a, b) => b.date.localeCompare(a.date)), [all, year, invoices, expenses, purchases]); // eslint-disable-line react-hooks/exhaustive-deps
  const props = useMemo(() => proposals(db(), lines), [lines, invoices, expenses, purchases]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => ({ 'a-traiter': lines.filter((l) => l.status === 'new').length, rapprochees: lines.filter((l) => l.status === 'matched').length, ignorees: lines.filter((l) => l.status === 'ignored').length, tout: lines.length }), [lines]);
  const status = FILTER_STATUS[filter] ?? null;
  const shown = useMemo(() => lines.filter((l) => (!status || l.status === status) && (!q.trim() || matches(`${l.label} ${money(l.amountCents)} ${fmtDate(l.date, 'dd/MM')}`, q))), [lines, status, q]);
  const shownIn = shown.reduce((n, l) => n + (l.amountCents > 0 ? l.amountCents : 0), 0);
  const shownOut = shown.reduce((n, l) => n + (l.amountCents < 0 ? l.amountCents : 0), 0);
  const sure = lines.filter((l) => l.status === 'new' && props.get(l.id)?.sure);
  const invById = useMemo(() => new Map(invoices.map((i) => [i.id, i])), [invoices]);
  const expById = useMemo(() => new Map(expenses.map((e) => [e.id, e])), [expenses]);
  const purById = useMemo(() => new Map(purchases.map((p) => [p.id, p])), [purchases]);
  const fairs = useTable('fairs');
  const standByRef = useMemo(() => new Map(openStandStatements(db()).map((s) => [s.ref, s])), [fairs, all]); // eslint-disable-line react-hooks/exhaustive-deps
  const [standFor, setStandFor] = useState<BankLine | null>(null);

  const run = async (f: () => Promise<unknown>, ok?: string) => {
    try { await f(); if (ok) toast.success(ok); } catch (e) { toast.error((e as Error).message); }
  };
  const validateAll = () => run(async () => { for (const l of sure) await applyProposal(db(), l, props.get(l.id)!); }, `${sure.length} opération${sure.length > 1 ? 's' : ''} rapprochée${sure.length > 1 ? 's' : ''}`);

  const describe = (l: BankLine, p?: BankProposal): React.ReactNode => {
    if (l.status !== 'new') {
      const base = l.matchKind ? DONE_LABEL[l.matchKind] : l.status === 'ignored' ? 'Ignorée' : 'Rapprochée';
      const inv = l.invoiceId ? invById.get(l.invoiceId) : undefined;
      const exp = l.expenseId ? expById.get(l.expenseId) : undefined;
      const pur = l.purchaseId ? purById.get(l.purchaseId) : undefined;
      return <>{base}{inv && <> · <Link className="font-mono underline" href={`/factures/fiche?id=${inv.id}`}>{inv.number}</Link></>}{exp && <> · {exp.supplier} ({EXPENSE_CATEGORY_LABEL[exp.category]})</>}{pur && <> · <Link className="font-mono underline" href={`/achats/fiche?id=${pur.id}`}>{pur.number}</Link></>}</>;
    }
    if (!p) return <span className="text-muted-foreground">À classer : choisissez ce que c’est.</span>;
    switch (p.kind) {
      case 'invoice': { const i = invById.get(p.invoiceId); return <>Paiement de <Link className="font-mono underline" href={`/factures/fiche?id=${p.invoiceId}`}>{i?.number}</Link>{i?.clientSnapshot?.name ? ` · ${i.clientSnapshot.name}` : ''}</>; }
      case 'payout': return p.source === 'eshop' ? 'Versement de votre boutique en ligne : ventes déjà comptées en recettes' : 'Versement de vos ventes par carte : déjà comptées en recettes';
      case 'expense': { const e = expById.get(p.expenseId); return <>Dépense déjà saisie : {e?.supplier} · {e?.label}</>; }
      case 'purchase': { const x = purById.get(p.purchaseId); return <>Achat de matière <span className="font-mono">{x?.number}</span></>; }
      case 'stand': { const st = standByRef.get(p.ref); return <>{p.direction === 'payout' ? 'Reversement à' : 'Remboursement de'} {st?.partnerName ?? 'une partenaire'} · stand partagé {st?.fairName ?? ''} (ni dépense ni recette)</>; }
      case 'new_expense': return <>Nouvelle dépense ? {p.supplier} · {EXPENSE_CATEGORY_LABEL[p.category]}</>;
      case 'urssaf': return 'Cotisations URSSAF : pas une dépense en micro-entreprise';
      case 'internal': return 'Retrait ou virement vers un compte personnel ?';
    }
  };

  const newExpense = (l: BankLine, p?: BankProposal) => setExpenseFor({
    line: l,
    initial: { date: l.date, amountCents: -l.amountCents, label: l.label.slice(0, 60), supplier: p?.kind === 'new_expense' ? p.supplier : '', category: p?.kind === 'new_expense' ? p.category : 'autre', method: /\bCB\b|CARTE/i.test(l.label) ? 'card' : 'transfer' },
  });

  return (
    <div className="grid gap-4">
      <StatementImport bank={w.bank} />

      {lines.length > 0 && (
        <Card>
          <CardHeader
            title={`Opérations ${year}`}
            icon={<Landmark />}
            description="Chaque opération se rapproche de ce qu’OrfèSync connaît déjà. Vérifiez, puis validez."
            action={sure.length > 0 && <Button size="sm" onClick={validateAll}><Check />Valider les {sure.length} propositions sûres</Button>}
          />
          <div className="flex flex-wrap items-center gap-2 border-y px-5 py-3">
            <FilterChips label="Opérations" value={filter} onChange={setFilter} options={[
              { value: 'a-traiter', label: 'À traiter', count: counts['a-traiter'], tone: 'primary' },
              { value: 'rapprochees', label: 'Rapprochées', count: counts.rapprochees },
              { value: 'ignorees', label: 'Ignorées', count: counts.ignorees },
              { value: 'tout', label: 'Tout', count: counts.tout },
            ]} />
            <SearchInput value={q} onChange={setQ} placeholder="Libellé, montant…" className="w-full sm:ml-auto sm:w-56" />
          </div>
          {shown.length === 0 ? (
            q.trim()
              ? <EmptyState title="Aucun résultat" action={<Button size="sm" variant="outline" onClick={() => setQ('')}>Effacer la recherche</Button>} />
              : filter === 'a-traiter'
                ? <EmptyState icon={<Check />} title="Tout est classé" description="Chaque opération de l’année est rapprochée ou ignorée. Prochain relevé : le mois prochain." />
                : <EmptyState title="Rien dans ce filtre" action={<Button size="sm" variant="outline" onClick={() => setFilter('tout')}>Voir tout</Button>} />
          ) : (
            <div className="divide-y">
              {shown.map((l) => {
                const p = l.status === 'new' ? props.get(l.id) : undefined;
                return (
                  <div key={l.id} className="grid gap-2 px-5 py-3 text-[14px] sm:grid-cols-[64px_minmax(0,1fr)_110px_auto] sm:items-center">
                    <span className="text-[12.5px] text-muted-foreground">{fmtDate(l.date, 'dd/MM')}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-[12.5px]">{l.label}</span>
                      <span className="block text-[12.5px]">{describe(l, p)}</span>
                    </span>
                    <span className={cn('font-mono sm:text-right', l.amountCents > 0 && 'text-success')}>{l.amountCents > 0 ? '+' : ''}{money(l.amountCents)}</span>
                    <span className="flex items-center justify-end gap-1">
                      {l.status !== 'new' ? (
                        <Button size="sm" variant="ghost" onClick={() => run(() => undoLine(db(), l))}><Undo2 />Défaire</Button>
                      ) : (
                        <>
                          {p && p.kind !== 'new_expense' && <Button size="sm" variant={p.sure ? 'default' : 'outline'} onClick={() => run(() => applyProposal(db(), l, p))}><Check />{p.kind === 'urssaf' || p.kind === 'internal' ? 'Ignorer' : 'Valider'}</Button>}
                          {p?.kind === 'new_expense' && <Button size="sm" variant="outline" onClick={() => newExpense(l, p)}>Créer la dépense</Button>}
                          <Menu>
                            <MenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="Autres choix"><MoreHorizontal /></Button></MenuTrigger>
                            <MenuContent>
                              {l.amountCents > 0 && <MenuItem onSelect={() => setInvoiceFor(l)}>Paiement d’une facture…</MenuItem>}
                              {l.amountCents > 0 && <MenuItem onSelect={() => run(() => applyProposal(db(), l, { kind: 'payout', source: 'eshop', sure: true }))}>Versement boutique en ligne</MenuItem>}
                              {l.amountCents > 0 && <MenuItem onSelect={() => run(() => applyProposal(db(), l, { kind: 'payout', source: 'card', sure: true }))}>Versement des ventes par carte</MenuItem>}
                              {l.amountCents < 0 && <MenuItem onSelect={() => newExpense(l, p)}>Créer une dépense…</MenuItem>}
                              {standByRef.size > 0 && <MenuItem onSelect={() => setStandFor(l)}>{l.amountCents < 0 ? 'Reversement à une partenaire de stand…' : 'Remboursement d’une partenaire de stand…'}</MenuItem>}
                              <MenuSeparator />
                              <MenuItem onSelect={() => run(() => ignoreLine(db(), l, 'personal'))}>Personnel ou virement interne</MenuItem>
                              {l.amountCents < 0 && <MenuItem onSelect={() => run(() => ignoreLine(db(), l, 'urssaf'))}>Cotisations URSSAF</MenuItem>}
                              <MenuItem onSelect={() => run(() => ignoreLine(db(), l, 'other'))}>Ignorer</MenuItem>
                            </MenuContent>
                          </Menu>
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {shown.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-5 py-2 text-[12.5px] text-muted-foreground">
              <span>{shown.length} opération{shown.length > 1 ? 's' : ''}</span>
              <span className="ml-auto">Entrées <span className="font-mono text-success">+{money(shownIn)}</span></span>
              <span>Sorties <span className="font-mono text-foreground">{money(shownOut)}</span></span>
            </div>
          )}
        </Card>
      )}

      <ExpenseDialog
        open={!!expenseFor}
        onOpenChange={(o) => !o && setExpenseFor(null)}
        initial={expenseFor?.initial}
        onSaved={async (e) => { if (expenseFor) await linkExpense(db(), expenseFor.line, e.id); }}
      />
      <InvoicePicker line={invoiceFor} onClose={() => setInvoiceFor(null)} />
      <StandPicker line={standFor} onClose={() => setStandFor(null)} />
    </div>
  );
}

function InvoicePicker({ line, onClose }: { line: BankLine | null; onClose: () => void }) {
  const [q, setQ] = useState('');
  const open = line ? matchContext(db()).invoices : [];
  // Le montant le plus proche d'abord ; la recherche (numéro, client) pour les longues listes.
  const sorted = line ? open.filter((i) => !q.trim() || matches(`${i.number} ${i.clientName}`, q)).sort((a, b) => Math.abs(a.remainingCents - line.amountCents) - Math.abs(b.remainingCents - line.amountCents)) : [];
  return (
    <Dialog open={!!line} onOpenChange={(o) => { if (!o) { setQ(''); onClose(); } }}>
      <DialogContent title="Paiement d’une facture" description={line ? `${money(line.amountCents)} reçus le ${fmtDate(line.date)}. Le paiement sera enregistré sur la facture choisie.` : undefined}>
        {open.length > 6 && <div className="px-4 pt-3"><SearchInput value={q} onChange={setQ} slash={false} placeholder="N° de facture, client…" /></div>}
        <div className="max-h-[60vh] divide-y overflow-y-auto p-2">
          {sorted.length === 0 && <p className="p-4 text-center text-[13.5px] text-muted-foreground">{q.trim() ? 'Aucune facture ne correspond.' : 'Aucune facture à encaisser.'}</p>}
          {sorted.map((i) => (
            <button key={i.id} type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-[14px] hover:bg-muted/60" onClick={async () => {
              if (!line) return;
              if (i.remainingCents < line.amountCents && !(await confirmDialog({ title: 'Le montant reçu dépasse le reste dû', description: `${money(line.amountCents)} reçus pour ${money(i.remainingCents)} restant sur ${i.number}. Le trop-perçu restera à régulariser (avoir ou remboursement).`, confirmLabel: 'Enregistrer quand même' }))) return;
              try { await linkInvoice(db(), line, i.id); toast.success(`Paiement enregistré sur ${i.number}`); onClose(); } catch (e) { toast.error((e as Error).message); }
            }}>
              <span className="font-mono text-[12.5px]">{i.number}</span>
              <span className="min-w-0 flex-1 truncate">{i.clientName}</span>
              {line && i.remainingCents === line.amountCents && <StatusPill tone="success">même montant</StatusPill>}
              <span className="font-mono">{money(i.remainingCents)}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function StatementImport({ bank }: { bank?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [help, setHelp] = useState(!bank);
  const lines = useTable('bankLines');
  const last = lines.reduce<string | undefined>((m, l) => (!l.deletedAt && (!m || l.date > m) ? l.date : m), undefined);
  const guide = bankGuide(bank) ?? bankGuide('autre')!;

  const onFiles = async (files: FileList | File[]) => {
    const list = [...files].filter((f) => /\.(csv|ofx|qfx|txt)$/i.test(f.name) || /csv|ofx|text/.test(f.type));
    if (!list.length) return void toast.error('Ce fichier n’est pas un relevé lisible : choisissez un export CSV ou OFX de votre banque (le PDF n’est pas lu).');
    setBusy(true);
    try {
      const parsed = (await Promise.all(list.map(readStatement))).flatMap(parseBankStatement);
      if (!parsed.length) return void toast.error('Aucune opération trouvée. Exportez le relevé au format CSV ou OFX.');
      const { added, skipped } = await importStatement(db(), parsed);
      if (!added) return void toast('Ce relevé était déjà importé : rien de nouveau.');
      toast.success(`${added} opération${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''}${skipped ? ` · ${skipped} déjà connue${skipped > 1 ? 's' : ''}` : ''}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4">
      <input ref={input} type="file" multiple accept=".csv,.ofx,.qfx,.txt" className="hidden" onChange={(e) => { if (e.target.files?.length) void onFiles(e.target.files); e.target.value = ''; }} />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) void onFiles(e.dataTransfer.files); }}
        className={cn('flex w-full items-center gap-3 border-2 border-dashed text-left transition-colors hover:border-primary/50', last ? 'px-4 py-3' : 'flex-col px-4 py-8 text-center', over && 'border-primary bg-muted')}
      >
        {busy ? <Loader2 className="size-6 shrink-0 animate-spin text-primary" /> : <FileUp className="size-6 shrink-0 text-primary" />}
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{last ? 'Importer un relevé' : 'Glissez le relevé de votre compte pro ici, ou cliquez pour le choisir'}</span>
          <span className="block text-[12.5px] text-muted-foreground">
            {last ? <>Exportez les opérations depuis le <b className="font-medium text-foreground">{fmtDate(last, 'd MMMM yyyy')}</b> : ce qui est déjà importé est ignoré.</> : 'CSV ou OFX, un ou plusieurs mois d’un coup.'} Lu sur cet appareil, rien n’est envoyé.
          </span>
        </span>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
        <label className="flex items-center gap-1.5 text-muted-foreground">
          Ma banque
          <NativeSelect aria-label="Ma banque" className="h-8 w-auto text-[12.5px]" value={bank ?? ''} onChange={(e) => { void saveWorkshop(db(), { bank: e.target.value || undefined }); setHelp(true); }}>
            <option value="">Choisir…</option>
            {BANK_GUIDES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </NativeSelect>
        </label>
        <button type="button" className="inline-flex items-center gap-1 text-primary hover:underline" onClick={() => setHelp(!help)} aria-expanded={help}>
          Où trouver le fichier ? <ChevronDown className={cn('size-3.5 transition-transform', help && 'rotate-180')} />
        </button>
      </div>
      {help && (
        <ol className="mt-2 list-decimal space-y-1 border-l-2 py-1 pl-8 text-[13px] text-muted-foreground">
          {guide.steps.map((s) => <li key={s}>{s}</li>)}
          <li className="-ml-3 list-none pt-1 text-[12px]">En général : les menus varient un peu selon les banques. Le PDF du relevé n’est pas lu : cherchez « CSV », « Excel », « OFX » ou « Money ».</li>
        </ol>
      )}
      {!lines.length && <EmptyState icon={<Landmark />} title="Aucun relevé importé" description="Une fois par mois : importez le relevé, validez les propositions, classez le reste. Les encaissements oubliés et les dépenses sans justificatif sautent aux yeux." />}
    </Card>
  );
}

/** Choix manuel du relevé de stand partagé réglé par l'opération (montant le plus proche d'abord). */
function StandPicker({ line, onClose }: { line: BankLine | null; onClose: () => void }) {
  const open = line ? openStandStatements(db()).filter((s) => Math.sign(s.amountCents) === -Math.sign(line.amountCents)) : [];
  const sorted = line ? open.sort((a, b) => Math.abs(a.amountCents + line.amountCents) - Math.abs(b.amountCents + line.amountCents)) : [];
  return (
    <Dialog open={!!line} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent title={line && line.amountCents < 0 ? 'Reversement à une partenaire' : 'Remboursement d’une partenaire'} description="Relevés de stand partagé pas encore réglés.">
        <div className="grid gap-1 p-4 sm:p-6">
          {sorted.length === 0 && <p className="text-[13.5px] text-muted-foreground">Aucun relevé à régler dans ce sens.</p>}
          {sorted.map((s) => (
            <button key={s.ref} type="button" className="flex min-h-11 items-center justify-between gap-3 border px-3 py-2 text-left text-[13.5px] hover:bg-muted/60" onClick={async () => {
              if (!line) return;
              try { await applyProposal(db(), line, { kind: 'stand', ref: s.ref, direction: line.amountCents < 0 ? 'payout' : 'refund', sure: false }); toast.success('Relevé du stand réglé'); onClose(); } catch (e) { toast.error((e as Error).message); }
            }}>
              <span className="min-w-0 truncate">{s.partnerName} · {s.fairName}</span>
              <span className="font-mono">{money(Math.abs(s.amountCents))}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
