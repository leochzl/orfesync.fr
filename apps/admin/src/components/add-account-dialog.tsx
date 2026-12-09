'use client';
import { useActionState, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Loader2, UserPlus } from 'lucide-react';
import { createAccount } from '@/server/actions';
import { WORKSHOP_OPTIONS, trialText } from '@/lib/account';
import { Button } from './ui/button';
import { Checkbox, Field, Input, Textarea } from './ui/input';
import { Select } from './ui/select';
import { Dialog, DialogContent, DialogTrigger } from './ui/overlay';
import { TrialPicker } from './trial-picker';
import { CopyField } from './copy-button';

function AddAccountForm({ defaultTrialDays, onDone }: { defaultTrialDays: number; onDone: () => void }) {
  const [state, action, pending] = useActionState(createAccount, undefined);
  const [trialDays, setTrialDays] = useState(defaultTrialDays);
  const [workshopType, setWorkshopType] = useState('precious');
  const [sendEmail, setSendEmail] = useState(true);

  if (state?.url && state.userId) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 border border-success/25 bg-success-soft px-4 py-3 text-[13.5px]">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
          <div>
            <p className="font-medium">Compte créé — essai de {trialText(trialDays)} en attente</p>
            <p className="text-foreground/75">{state.error ?? (sendEmail ? 'L’invitation est partie par e-mail.' : 'Aucun e-mail envoyé : transmettez le lien vous-même.')} L’essai démarrera à la première connexion.</p>
          </div>
        </div>
        <Field label="Lien pour choisir son mot de passe" hint="À envoyer aussi par SMS ou messagerie si besoin.">
          <CopyField value={state.url} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onDone}>Fermer</Button>
          <Button asChild onClick={onDone}><Link href={`/ateliers/${state.userId}`}>Voir la fiche</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Prénom"><Input name="firstName" required autoFocus autoComplete="off" /></Field>
        <Field label="Nom"><Input name="lastName" autoComplete="off" /></Field>
      </div>
      <Field label="E-mail"><Input name="email" type="email" required autoComplete="off" placeholder="contact@atelier.fr" /></Field>
      <Field label="Nom de l’atelier (facultatif)"><Input name="workshopName" autoComplete="off" placeholder="Ex. Atelier des Lilas" /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Ville"><Input name="city" autoComplete="off" /></Field>
        <Field label="Type d’atelier">
          <Select value={workshopType} onValueChange={setWorkshopType} options={WORKSHOP_OPTIONS} searchable={false} />
          <input type="hidden" name="workshopType" value={workshopType} />
        </Field>
      </div>
      <Field label="Essai gratuit" hint="Démarre à la première connexion, pas avant.">
        <TrialPicker value={trialDays} onChange={setTrialDays} />
      </Field>
      <Field label="Note interne (facultatif)"><Textarea name="note" rows={2} placeholder="Ex. rencontré sur un salon, atelier testeur…" className="min-h-16" /></Field>
      <Checkbox name="sendEmail" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} label="Envoyer l’invitation par e-mail maintenant" />
      {state?.error && (
        <p role="alert" className="border border-danger/20 bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error} {state.userId && <Link href={`/ateliers/${state.userId}`} className="underline" onClick={onDone}>Voir ce compte</Link>}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onDone}>Annuler</Button>
        <Button disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <UserPlus />} Créer le compte</Button>
      </div>
    </form>
  );
}

/** « Ajouter un atelier » : compte sans mot de passe + essai en attente + invitation. */
export function AddAccountDialog({ defaultTrialDays, compact }: { defaultTrialDays: number; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setKey((k) => k + 1); }}>
      <DialogTrigger asChild>
        <Button size={compact ? 'sm' : 'default'} className={compact ? 'h-10 gap-2.5 px-1 sm:pr-4' : undefined} aria-label="Ajouter un atelier">
          {compact ? <span className="grid size-8 place-items-center bg-white/15"><UserPlus /></span> : <UserPlus />}
          <span className={compact ? 'hidden sm:inline' : undefined}>Ajouter un atelier</span>
        </Button>
      </DialogTrigger>
      <DialogContent title="Ajouter un atelier" description="Le compte est créé tout de suite ; la créatrice ou le créateur choisit son mot de passe via le lien d’invitation.">
        <AddAccountForm key={key} defaultTrialDays={defaultTrialDays} onDone={() => { setOpen(false); setKey((k) => k + 1); }} />
      </DialogContent>
    </Dialog>
  );
}
