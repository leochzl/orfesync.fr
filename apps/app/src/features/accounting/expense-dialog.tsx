'use client';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { Expense } from '@orfesync/db-local';
import type { PaymentMethod } from '@orfesync/stock';
import { db } from '@/lib/data';
import { removeWithUndo } from '@/lib/undo';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/domain/accounting';
import { METHOD_LABEL, isoDay } from '@/lib/domain/invoices';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { MoneyInput } from '@/components/metal';
import { PhotoPicker } from '@/components/photo-picker';
import { FilterChips } from '@/components/ui/filter-chips';
import { useTable } from '@/lib/hooks';

type Form = Pick<Expense, 'date' | 'supplier' | 'label' | 'category' | 'method'> & { amountCents?: number; receiptBlobId?: string };
const EMPTY = (): Form => ({ date: isoDay(), supplier: '', label: '', category: 'fournitures', method: 'card' });

/** Saisie d'une dépense (justificatif photographié). `expense` absent = nouvelle. */
export function ExpenseDialog({ open, onOpenChange, expense, initial, onSaved }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  expense?: Expense;
  /** Valeurs proposées pour une nouvelle dépense (ex. depuis une opération du relevé). */
  initial?: Partial<Form>;
  /** Appelé avec la dépense enregistrée. */
  onSaved?: (e: Expense) => void | Promise<void>;
}) {
  const [f, setF] = useState<Form>(EMPTY());
  useEffect(() => {
    if (open) setF(expense ? { ...expense } : { ...EMPTY(), ...initial });
  }, [open, expense]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  // Fournisseurs déjà saisis, du plus récent au plus ancien : proposés à la frappe ; en choisir un reprend sa catégorie et son paiement.
  const expenses = useTable('expenses');
  const lastBySupplier = useMemo(() => {
    const m = new Map<string, Expense>();
    for (const e of [...expenses].sort((a, b) => b.date.localeCompare(a.date))) if (!e.deletedAt && e.supplier && !m.has(e.supplier.toLowerCase())) m.set(e.supplier.toLowerCase(), e);
    return m;
  }, [expenses]);
  const known = useMemo(() => [...lastBySupplier.values()].map((e) => e.supplier), [lastBySupplier]);
  const pickSupplier = (supplier: string) => {
    const last = !expense ? lastBySupplier.get(supplier.trim().toLowerCase()) : undefined;
    set(last ? { supplier, category: last.category, method: last.method } : { supplier });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={expense ? 'Modifier la dépense' : 'Nouvelle dépense'}>
        <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => e.preventDefault()}>
          {/* Téléphone : on photographie le ticket d'abord, on recopie ensuite montant et fournisseur en l'ayant sous les yeux. */}
          <Field label="Justificatif (photo du ticket ou de la facture)"><PhotoPicker ids={f.receiptBlobId ? [f.receiptBlobId] : []} onChange={(ids) => set({ receiptBlobId: ids[0] })} max={1} label="Ticket" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Montant TTC"><MoneyInput valueCents={f.amountCents} onChangeCents={(c) => set({ amountCents: c })} /></Field>
            <Field label="Date"><DateInput value={f.date} onValueChange={(v) => set({ date: v || isoDay() })} clearable={false} /></Field>
            <Field label="Fournisseur" className="col-span-2 sm:col-span-1" hint={known.length ? 'Un fournisseur déjà saisi reprend sa catégorie et son paiement.' : undefined}>
              <Input list="expense-suppliers" value={f.supplier} onChange={(e) => pickSupplier(e.target.value)} placeholder="Ex. fournisseur d’apprêts" autoComplete="off" />
              <datalist id="expense-suppliers">{known.map((k) => <option key={k} value={k} />)}</datalist>
            </Field>
            <Field label="Libellé" className="col-span-2 sm:col-span-1"><Input value={f.label} onChange={(e) => set({ label: e.target.value })} placeholder="Ex. fermoirs, écrins" /></Field>
            <Field label="Catégorie" className="col-span-2 sm:col-span-1">
              <NativeSelect value={f.category} onChange={(e) => set({ category: e.target.value as Expense['category'] })}>
                {(Object.keys(EXPENSE_CATEGORY_LABEL) as Expense['category'][]).map((k) => <option key={k} value={k}>{EXPENSE_CATEGORY_LABEL[k]}</option>)}
              </NativeSelect>
            </Field>
          </div>
          <Field label="Paiement">
            <FilterChips<PaymentMethod> label="Paiement" value={f.method} onChange={(method) => set({ method })} className="sm:flex-wrap"
              options={(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
          </Field>
          <DialogFooter>
            {expense && (
              <Button type="button" variant="ghost" className="mr-auto text-danger" onClick={async () => {
                // Suppression récupérable : pas de question, « Annuler » pendant 8 s (docs/13_ERGONOMIE.md §1).
                onOpenChange(false);
                // Rapprochée d'une opération du relevé : l'opération se relit « à traiter » (et redevient rapprochée si on annule).
                const linked = db().all('bankLines').some((l) => !l.deletedAt && l.status === 'matched' && l.matchKind === 'expense' && l.expenseId === expense.id);
                await removeWithUndo('expenses', expense.id, `Dépense « ${expense.label} » supprimée${linked ? ' : son opération du relevé repasse à traiter' : ''}`);
              }}>Supprimer</Button>
            )}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" onClick={async () => {
              if (!f.supplier.trim() || !f.label.trim()) return void toast.error('Fournisseur et libellé sont nécessaires.');
              if (!f.amountCents || f.amountCents <= 0) return void toast.error('Montant invalide.');
              const data = { date: f.date, supplier: f.supplier.trim(), label: f.label.trim(), category: f.category, method: f.method, amountCents: f.amountCents, receiptBlobId: f.receiptBlobId };
              const saved = expense ? await db().update('expenses', expense.id, data) : await db().insert('expenses', data);
              await onSaved?.(saved);
              toast.success('Dépense enregistrée');
              onOpenChange(false);
            }}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
