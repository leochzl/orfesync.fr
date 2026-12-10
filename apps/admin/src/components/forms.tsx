'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Pencil, Plus, Save, ShieldPlus } from 'lucide-react';
import { addNote, promoteAdmin, saveAnnouncement, saveReferral, saveSettings, updateAccount } from '@/server/actions';
import { AUDIENCE_OPTIONS, TRIAL_OPTIONS } from '@/lib/account';
import { Button } from './ui/button';
import { Checkbox, Field, Input, Textarea } from './ui/input';
import { Select } from './ui/select';
import { DateInput } from './ui/date-input';
import { Dialog, DialogContent, DialogTrigger } from './ui/overlay';
import { TrialPicker } from './trial-picker';

type Result = { ok?: boolean; error?: string } | undefined;

/** Affiche le toast de succès / l'erreur d'un `useActionState`, une fois par résultat. */
function useResultToast(state: Result, success: string, onOk?: () => void) {
  const last = useRef<Result>(undefined);
  useEffect(() => {
    if (!state || state === last.current) return;
    last.current = state;
    if (state.error) toast.error(state.error);
    else if (state.ok) { toast.success(success); onOk?.(); }
  }, [state, success, onOk]);
}

const Submit = ({ pending, children, icon }: { pending: boolean; children: React.ReactNode; icon?: React.ReactNode }) => (
  <Button disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : icon} {children}</Button>
);

// ---------------------------------------------------------------- Fiche compte

export function EditAccountDialog({ userId, name, email }: { userId: string; name: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateAccount.bind(null, userId), undefined);
  useResultToast(state, 'Compte modifié', () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><Pencil /> Modifier</Button></DialogTrigger>
      <DialogContent title="Modifier le compte" description="Corriger le nom ou l’adresse de connexion. Le mot de passe ne change pas.">
        <form action={action} className="space-y-4">
          <Field label="Nom complet"><Input name="name" defaultValue={name} required /></Field>
          <Field label="E-mail de connexion" hint="Prévenez l’atelier : c’est avec cette adresse qu’il se connectera."><Input name="email" type="email" defaultValue={email} required /></Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuler</Button><Submit pending={pending} icon={<Save />}>Enregistrer</Submit></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NoteForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState(addNote.bind(null, userId), undefined);
  const ref = useRef<HTMLFormElement>(null);
  useResultToast(state, 'Note ajoutée', () => ref.current?.reset());
  return (
    <form ref={ref} action={action} className="space-y-2">
      <Textarea name="body" rows={2} placeholder="Appel, demande particulière, suivi…" className="min-h-16" required />
      <div className="flex justify-end"><Button size="sm" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Plus />} Ajouter la note</Button></div>
    </form>
  );
}

// ---------------------------------------------------------------- Annonces

const TONE_OPTIONS = [
  { value: 'info', label: 'Information (grenat)' },
  { value: 'success', label: 'Nouveauté (vert)' },
  { value: 'warning', label: 'Important (orange)' },
];

export interface AnnouncementInput { id: string; title: string | null; message: string; tone: string; audience: string; linkUrl: string | null; linkLabel: string | null; startsAt: string | null; endsAt: string | null }

export function AnnouncementDialog({ initial }: { initial?: AnnouncementInput }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveAnnouncement.bind(null, initial?.id ?? null), undefined);
  const [tone, setTone] = useState(initial?.tone ?? 'info');
  const [audience, setAudience] = useState(initial?.audience ?? 'all');
  const [startsAt, setStartsAt] = useState(initial?.startsAt ?? '');
  const [endsAt, setEndsAt] = useState(initial?.endsAt ?? '');
  useResultToast(state, initial ? 'Annonce modifiée' : 'Annonce publiée', () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {initial ? <Button size="icon-sm" variant="ghost" aria-label="Modifier" title="Modifier"><Pencil /></Button> : <Button><Plus /> Nouvelle annonce</Button>}
      </DialogTrigger>
      <DialogContent title={initial ? 'Modifier l’annonce' : 'Nouvelle annonce'} description="Bandeau affiché en haut de l’app, fermable par chaque atelier.">
        <form action={action} className="space-y-4">
          <Field label="Titre (facultatif)"><Input name="title" defaultValue={initial?.title ?? ''} maxLength={120} placeholder="Nouveau : la compta en un clic" /></Field>
          <Field label="Message"><Textarea name="message" defaultValue={initial?.message ?? ''} maxLength={400} required rows={3} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Ton"><Select value={tone} onValueChange={setTone} options={TONE_OPTIONS} searchable={false} /><input type="hidden" name="tone" value={tone} /></Field>
            <Field label="Public"><Select value={audience} onValueChange={setAudience} options={AUDIENCE_OPTIONS} searchable={false} /><input type="hidden" name="audience" value={audience} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
            <Field label="Lien (facultatif)"><Input name="linkUrl" defaultValue={initial?.linkUrl ?? ''} placeholder="https://orfesync.fr/… ou /compta" /></Field>
            <Field label="Texte du lien"><Input name="linkLabel" defaultValue={initial?.linkLabel ?? ''} placeholder="Découvrir" maxLength={60} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Début (facultatif)" hint="Vide = tout de suite"><DateInput value={startsAt} onValueChange={setStartsAt} /><input type="hidden" name="startsAt" value={startsAt} /></Field>
            <Field label="Fin (facultatif)" hint="Vide = jusqu’à désactivation"><DateInput value={endsAt} onValueChange={setEndsAt} min={startsAt || undefined} /><input type="hidden" name="endsAt" value={endsAt} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuler</Button><Submit pending={pending} icon={<Save />}>{initial ? 'Enregistrer' : 'Publier'}</Submit></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Réglages

export function SettingsForm({ trialDays, inviteDays }: { trialDays: number; inviteDays: number }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  const [days, setDays] = useState(TRIAL_OPTIONS.some((o) => o.days === trialDays) ? trialDays : 30);
  const [invite, setInvite] = useState(String(inviteDays));
  useResultToast(state, 'Réglages enregistrés');
  return (
    <form action={action} className="space-y-5">
      <Field label="Durée d’essai par défaut" hint="Proposée à l’approbation des demandes du site et à la création d’un compte. Modifiable au cas par cas.">
        <TrialPicker value={days} onChange={setDays} />
      </Field>
      <Field label="Validité des liens d’invitation">
        <Select value={invite} onValueChange={setInvite} searchable={false} options={[{ value: '3', label: '3 jours' }, { value: '7', label: '7 jours' }, { value: '14', label: '14 jours' }, { value: '30', label: '30 jours' }]} className="sm:max-w-60" />
        <input type="hidden" name="inviteDays" value={invite} />
      </Field>
      <Submit pending={pending} icon={<Save />}>Enregistrer</Submit>
    </form>
  );
}

export function PromoteAdminForm() {
  const [state, action, pending] = useActionState(promoteAdmin, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useResultToast(state, 'Accès admin donné', () => ref.current?.reset());
  return (
    <form ref={ref} action={action} className="flex flex-wrap gap-2">
      <Input name="email" type="email" required placeholder="E-mail d’un compte existant" className="min-w-56 flex-1" />
      <Button variant="outline" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <ShieldPlus />} Donner l’accès admin</Button>
    </form>
  );
}

// ---------------------------------------------------------------- Parrainage

/** Code de parrainage d'un compte (fiche atelier) : code personnalisé, ambassadrice, libellé interne. */
export function ReferralForm({ userId, code, ambassador, label }: { userId: string; code: string | null; ambassador: boolean; label: string | null }) {
  const [state, action, pending] = useActionState(saveReferral.bind(null, userId), undefined);
  useResultToast(state, 'Code de parrainage enregistré');
  return (
    <form action={action} className="space-y-3">
      <Field label="Code" hint="3 à 32 caractères : minuscules, chiffres, tirets (ex. juliette). Changer le code casse les liens déjà partagés.">
        <Input name="code" defaultValue={code ?? ''} placeholder="juliette" required pattern="[a-z0-9][a-z0-9-]{1,30}[a-z0-9]" className="font-mono" />
      </Field>
      <Field label="Libellé interne (facultatif)"><Input name="label" defaultValue={label ?? ''} placeholder="Ambassadrice Marseille" /></Field>
      <Checkbox name="ambassador" defaultChecked={ambassador} label="Ambassadrice" />
      <div className="flex justify-end"><Submit pending={pending} icon={<Save />}>Enregistrer</Submit></div>
    </form>
  );
}
