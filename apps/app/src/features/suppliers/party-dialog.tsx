'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { Counterparty } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { createParty, updateParty, type PartyInput, type PartyKind } from '@/lib/domain/suppliers';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect } from '@/components/ui/input';

const ID_TYPES: [NonNullable<Counterparty['idDocument']>['type'], string][] = [
  ['cni', 'Carte d’identité'], ['passport', 'Passeport'], ['titre_sejour', 'Titre de séjour'], ['permis', 'Permis de conduire'], ['other', 'Autre'],
];

const toInput = (c?: Counterparty): PartyInput => ({
  name: c?.name ?? '', firstName: c?.firstName, email: c?.email, phone: c?.phone, address: c?.address ?? {}, idDocument: c?.idDocument,
});

/** Créer ou modifier un fournisseur / un vendeur particulier. */
export function PartyDialog({ open, onOpenChange, kind, party, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; kind: PartyKind; party?: Counterparty; onSaved?: (id: string) => void;
}) {
  const [f, setF] = useState<PartyInput>(() => toInput(party));
  useEffect(() => { if (open) setF(toInput(party)); }, [open, party]);
  const set = (p: Partial<PartyInput>) => setF((x) => ({ ...x, ...p }));
  const setAddr = (p: Partial<NonNullable<PartyInput['address']>>) => setF((x) => ({ ...x, address: { ...x.address, ...p } }));
  const individual = kind === 'individual';

  const submit = async () => {
    try {
      const id = party ? (await updateParty(db(), party.id, f), party.id) : await createParty(db(), kind, f);
      toast.success(party ? 'Fiche enregistrée' : individual ? 'Vendeur ajouté' : 'Fournisseur ajouté');
      onOpenChange(false);
      onSaved?.(id);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={party ? 'Modifier la fiche' : individual ? 'Nouveau vendeur particulier' : 'Nouveau fournisseur'}
        description={party ? 'Le livre de police garde les informations telles qu’elles étaient au moment de chaque achat.' : undefined}
      >
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            {individual && <Field label="Prénom"><Input value={f.firstName ?? ''} onChange={(e) => set({ firstName: e.target.value })} /></Field>}
            <Field label={individual ? 'Nom' : 'Nom ou raison sociale'} className={individual ? '' : 'sm:col-span-2'}>
              <Input autoFocus value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={individual ? '' : 'Comptoir des métaux'} />
            </Field>
            <Field label="E-mail"><Input type="email" value={f.email ?? ''} onChange={(e) => set({ email: e.target.value })} /></Field>
            <Field label="Téléphone"><Input type="tel" value={f.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} /></Field>
            <Field label="Adresse" className="sm:col-span-2"><Input value={f.address?.line1 ?? ''} onChange={(e) => setAddr({ line1: e.target.value })} /></Field>
            <Field label="Code postal"><Input value={f.address?.postalCode ?? ''} onChange={(e) => setAddr({ postalCode: e.target.value })} inputMode="numeric" /></Field>
            <Field label="Ville"><Input value={f.address?.city ?? ''} onChange={(e) => setAddr({ city: e.target.value })} /></Field>
            {individual && (
              <>
                <Field label="Pièce d’identité">
                  <NativeSelect value={f.idDocument?.type ?? 'cni'} onChange={(e) => set({ idDocument: { number: f.idDocument?.number ?? '', ...f.idDocument, type: e.target.value as NonNullable<Counterparty['idDocument']>['type'] } })}>
                    {ID_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </NativeSelect>
                </Field>
                <Field label="Numéro"><Input className="font-mono" value={f.idDocument?.number ?? ''} onChange={(e) => set({ idDocument: { type: f.idDocument?.type ?? 'cni', ...f.idDocument, number: e.target.value } })} /></Field>
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit">{party ? 'Enregistrer' : 'Ajouter'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
