'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { Expense } from '@orfesync/db-local';
import type { PaymentMethod } from '@orfesync/stock';
import { db } from '@/lib/data';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/domain/accounting';
import { METHOD_LABEL, isoDay } from '@/lib/domain/invoices';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { MoneyInput } from '@/components/metal';
import { PhotoPicker } from '@/components/photo-picker';

type Form = Pick<Expense, 'date' | 'supplier' | 'label' | 'category' | 'method'> & { amountCents?: number; receiptBlobId?: string };
const EMPTY = (): Form => ({ date: isoDay(), supplier: '', label: '', category: 'fournitures', method: 'card' });

/** Saisie d'une dépense (justificatif photographié). `expense` absent = nouvelle. */
export function ExpenseDialog({ open, onOpenChange, expense }: { open: boolean; onOpenChange: (v: boolean) => void; expense?: Expense }) {
  const [f, setF] = useState<Form>(EMPTY());
  useEffect(() => {
    if (open) setF(expense ? { ...expense } : EMPTY());
  }, [open, expense]);
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={expense ? 'Modifier la dépense' : 'Nouvelle dépense'}>
        <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => e.preventDefault()}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date"><DateInput value={f.date} onValueChange={(v) => set({ date: v || isoDay() })} clearable={false} /></Field>
            <Field label="Montant TTC"><MoneyInput valueCents={f.amountCents} onChangeCents={(c) => set({ amountCents: c })} /></Field>
            <Field label="Fournisseur"><Input value={f.supplier} onChange={(e) => set({ supplier: e.target.value })} placeholder="Ex. fournisseur d’apprêts" /></Field>
            <Field label="Libellé"><Input value={f.label} onChange={(e) => set({ label: e.target.value })} placeholder="Ex. fermoirs, écrins" /></Field>
            <Field label="Catégorie">
              <NativeSelect value={f.category} onChange={(e) => set({ category: e.target.value as Expense['category'] })}>
                {(Object.keys(EXPENSE_CATEGORY_LABEL) as Expense['category'][]).map((k) => <option key={k} value={k}>{EXPENSE_CATEGORY_LABEL[k]}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Paiement">
              <NativeSelect value={f.method} onChange={(e) => set({ method: e.target.value as PaymentMethod })}>
                {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
              </NativeSelect>
            </Field>
          </div>
          <Field label="Justificatif"><PhotoPicker ids={f.receiptBlobId ? [f.receiptBlobId] : []} onChange={(ids) => set({ receiptBlobId: ids[0] })} max={1} label="Ticket" /></Field>
          <DialogFooter>
            {expense && (
              <Button type="button" variant="ghost" className="mr-auto text-danger" onClick={async () => {
                if (!confirm('Supprimer cette dépense ?')) return;
                await db().remove('expenses', expense.id);
                onOpenChange(false);
              }}>Supprimer</Button>
            )}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" onClick={async () => {
              if (!f.supplier.trim() || !f.label.trim()) return void toast.error('Fournisseur et libellé sont nécessaires.');
              if (!f.amountCents || f.amountCents <= 0) return void toast.error('Montant invalide.');
              const data = { date: f.date, supplier: f.supplier.trim(), label: f.label.trim(), category: f.category, method: f.method, amountCents: f.amountCents, receiptBlobId: f.receiptBlobId };
              if (expense) await db().update('expenses', expense.id, data);
              else await db().insert('expenses', data);
              toast.success('Dépense enregistrée');
              onOpenChange(false);
            }}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
