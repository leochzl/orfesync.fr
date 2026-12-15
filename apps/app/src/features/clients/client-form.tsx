'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import type { Client } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { parseRingSizes, saveClient } from '@/lib/domain/clients';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { cn } from '@/lib/utils';

type Form = Partial<Client> & { ringText?: string };

/** Coordonnées d'un client (particulier ou boutique). `compact` : création rapide depuis une facture ou une commande. */
export function ClientFields({ value, onChange, compact }: { value: Form; onChange: (v: Form) => void; compact?: boolean }) {
  const set = (p: Form) => onChange({ ...value, ...p });
  const b2b = value.kind === 'b2b';
  return (
    // Colonnes selon la place réelle (fiche à côté d’autres cartes sur iPad paysage, fenêtre, pleine largeur)
    <div className="@container grid gap-4">
      <div className="flex gap-2" role="radiogroup" aria-label="Type de client">
        {(['b2c', 'b2b'] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={value.kind === k} onClick={() => set({ kind: k })}
            className={cn('flex-1 border px-3 py-2 text-left text-sm', value.kind === k ? 'border-primary bg-primary-soft font-medium' : 'hover:bg-muted')}>
            {k === 'b2c' ? 'Particulier' : 'Boutique, professionnel'}
          </button>
        ))}
      </div>
      <div className="grid gap-3 @[22rem]:grid-cols-2">
        {!b2b && <Field label="Prénom"><Input value={value.firstName ?? ''} onChange={(e) => set({ firstName: e.target.value })} autoComplete="off" /></Field>}
        <Field label={b2b ? 'Raison sociale' : 'Nom'} className={b2b ? '@[22rem]:col-span-2' : ''}><Input value={value.name ?? ''} onChange={(e) => set({ name: e.target.value })} required autoComplete="off" /></Field>
        <Field label="E-mail"><Input type="email" value={value.email ?? ''} onChange={(e) => set({ email: e.target.value })} autoComplete="off" /></Field>
        <Field label="Téléphone"><Input type="tel" value={value.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} autoComplete="off" /></Field>
      </div>
      <div className="grid gap-3 @[26rem]:grid-cols-[1fr_110px_1fr]">
        <Field label="Adresse" className="@[26rem]:col-span-3"><Input value={value.address?.line1 ?? ''} onChange={(e) => set({ address: { ...value.address, line1: e.target.value } })} /></Field>
        <Field label="Complément" className={compact ? 'hidden' : '@[26rem]:col-span-3'}><Input value={value.address?.line2 ?? ''} onChange={(e) => set({ address: { ...value.address, line2: e.target.value } })} /></Field>
        <Field label="Code postal"><Input inputMode="numeric" value={value.address?.postalCode ?? ''} onChange={(e) => set({ address: { ...value.address, postalCode: e.target.value } })} /></Field>
        <Field label="Ville" className="@[26rem]:col-span-2"><Input value={value.address?.city ?? ''} onChange={(e) => set({ address: { ...value.address, city: e.target.value } })} /></Field>
      </div>
      {b2b && (
        <div className="grid gap-3 @[22rem]:grid-cols-2">
          <Field label="SIRET"><Input inputMode="numeric" value={value.siret ?? ''} onChange={(e) => set({ siret: e.target.value })} /></Field>
          <Field label="N° de TVA intracommunautaire"><Input value={value.tvaIntra ?? ''} onChange={(e) => set({ tvaIntra: e.target.value })} /></Field>
        </div>
      )}
      {!b2b && !compact && (
        <div className="grid gap-3 @[22rem]:grid-cols-2">
          <Field label="Tours de doigt" hint="Séparés par des virgules : 52, 54"><Input value={value.ringText ?? (value.ringSizes ?? []).join(', ')} onChange={(e) => set({ ringText: e.target.value })} /></Field>
          <Field label="Anniversaire"><DateInput kind="birth" value={value.birthday ?? ''} onValueChange={(v) => set({ birthday: v || undefined })} /></Field>
        </div>
      )}
      {!compact && (
        <>
          <Field label="Notes"><Textarea value={value.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Goûts, allergies au nickel, pièces déjà achetées…" /></Field>
          <Checkbox checked={!!value.consentMarketing} onChange={(e) => set({ consentMarketing: e.target.checked })} label="Accepte de recevoir des nouvelles de l’atelier (collections, salons)" />
        </>
      )}
    </div>
  );
}

export const formToClient = (f: Form): Partial<Client> => {
  const { ringText, ...rest } = f;
  return { ...rest, ...(ringText !== undefined ? { ringSizes: parseRingSizes(ringText) } : {}) };
};

/** Fenêtre « Nouveau client » ; renvoie l'id créé. */
export function NewClientDialog({ open, onOpenChange, onCreated, defaultKind = 'b2c' }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated?: (id: string) => void; defaultKind?: Client['kind'] }) {
  const [form, setForm] = useState<Form>({ kind: defaultKind });
  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setForm({ kind: defaultKind }); }}>
      <DialogContent title="Nouveau client">
        <form className="grid gap-5 p-4 sm:p-6" onSubmit={(e) => e.preventDefault()}>
          <ClientFields value={form} onChange={setForm} compact />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" onClick={async () => {
              if (!form.name?.trim()) return void toast.error('Le nom est obligatoire.');
              const c = await saveClient(db(), undefined, formToClient(form));
              toast.success('Client ajouté');
              onOpenChange(false);
              setForm({ kind: defaultKind });
              onCreated?.(c.id);
            }}>Ajouter</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
