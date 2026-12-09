'use client';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Check, Link2, Loader2, MailCheck, NotebookPen, RotateCw, Trash2, X } from 'lucide-react';
import { approveRequest, deleteRequest, inviteLink, rejectRequest, saveRequestNote } from '@/server/actions';
import { trialText } from '@/lib/account';
import { Button } from './ui/button';
import { Checkbox, Field, Textarea } from './ui/input';
import { Dialog, DialogContent } from './ui/overlay';
import { TrialPicker } from './trial-picker';
import { CopyField, copyText } from './copy-button';
import type { RequestState } from '@/lib/account';

/** Actions d'une demande d'essai : approuver (durée d'essai), renvoyer, copier le lien, refuser, note interne, supprimer. */
export function RequestActions({ id, name, state, trialDays, defaultTrialDays, note }: { id: string; name: string; state: RequestState; trialDays: number | null; defaultTrialDays: number; note: string | null }) {
  const [dialog, setDialog] = useState<null | 'approve' | 'reject' | 'note' | 'delete'>(null);
  const [days, setDays] = useState(trialDays ?? defaultTrialDays);
  const [notify, setNotify] = useState(true);
  const [text, setText] = useState(note ?? '');
  const [url, setUrl] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => { if (!pending) { setDialog(null); setUrl(null); } };

  const approve = () => start(async () => {
    const r = await approveRequest(id, days);
    if (r?.url) setUrl(r.url);
    if (r?.error) toast.error(r.error);
    else toast.success(state === 'pending' || state === 'rejected' ? 'Invitation envoyée' : 'Invitation renvoyée');
  });
  const copy = () => start(async () => {
    const r = await inviteLink(id);
    if (r?.url) await copyText(r.url);
    else if (r?.error) toast.error(r.error);
  });

  const invited = state === 'approved' || state === 'expired';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {(state === 'pending' || state === 'rejected') && <Button size="sm" onClick={() => setDialog('approve')}><Check /> Approuver</Button>}
      {invited && <Button size="sm" variant={state === 'expired' ? 'default' : 'outline'} onClick={() => setDialog('approve')}><RotateCw /> Renvoyer</Button>}
      {invited && <Button size="icon-sm" variant="outline" onClick={copy} disabled={pending} title="Copier le lien d’invitation" aria-label="Copier le lien d’invitation"><Link2 /></Button>}
      {state === 'pending' && <Button size="sm" variant="ghost" onClick={() => setDialog('reject')}><X /> Refuser</Button>}
      <Button size="icon-sm" variant="ghost" onClick={() => setDialog('note')} title="Note interne" aria-label="Note interne" className={note ? 'text-brand-600' : 'text-muted-foreground'}><NotebookPen /></Button>
      <Button size="icon-sm" variant="ghost" onClick={() => setDialog('delete')} title="Supprimer la demande" aria-label="Supprimer la demande" className="text-muted-foreground hover:text-danger"><Trash2 /></Button>

      <Dialog open={dialog === 'approve'} onOpenChange={(o) => !o && close()}>
        <DialogContent title={invited ? `Renvoyer l’invitation à ${name}` : `Approuver la demande de ${name}`} description="Un nouveau lien est envoyé par e-mail. L’essai démarre à la première connexion.">
          {url ? (
            <div className="space-y-4">
              <p className="flex items-center gap-2 text-[13.5px]"><MailCheck className="size-4 text-success" /> Invitation prête : essai de {trialText(days)}.</p>
              <CopyField value={url} />
              <div className="flex justify-end"><Button onClick={close}>Fermer</Button></div>
            </div>
          ) : (
            <div className="space-y-4">
              <Field label="Essai gratuit"><TrialPicker value={days} onChange={setDays} /></Field>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={close} disabled={pending}>Annuler</Button>
                <Button onClick={approve} disabled={pending}>{pending && <Loader2 className="animate-spin" />} {invited ? 'Renvoyer l’invitation' : 'Approuver et inviter'}</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'reject'} onOpenChange={(o) => !o && close()}>
        <DialogContent title={`Refuser la demande de ${name} ?`} description="La demande passe dans « Refusées » ; vous pourrez toujours l’approuver plus tard.">
          <Checkbox checked={notify} onChange={(e) => setNotify(e.target.checked)} label="Prévenir par un e-mail courtois" />
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={close} disabled={pending}>Annuler</Button>
            <Button variant="danger" disabled={pending} onClick={() => start(async () => { const r = await rejectRequest(id, notify); if (r?.error) toast.error(r.error); else toast.success('Demande refusée'); setDialog(null); })}>{pending && <Loader2 className="animate-spin" />} Refuser</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'delete'} onOpenChange={(o) => !o && close()}>
        <DialogContent title={`Supprimer la demande de ${name} ?`} description="Elle disparaît définitivement de la liste (utile pour les tests, doublons ou spam). Aucun e-mail n’est envoyé.">
          <div className="mt-1 flex justify-end gap-2">
            <Button variant="outline" onClick={close} disabled={pending}>Annuler</Button>
            <Button variant="danger" disabled={pending} onClick={() => start(async () => { const r = await deleteRequest(id); if (r?.error) toast.error(r.error); else toast.success('Demande supprimée'); setDialog(null); })}>{pending && <Loader2 className="animate-spin" />} Supprimer</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'note'} onOpenChange={(o) => !o && close()}>
        <DialogContent title="Note interne" description="Visible uniquement dans l’admin.">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} autoFocus />
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={close} disabled={pending}>Annuler</Button>
            <Button disabled={pending} onClick={() => start(async () => { await saveRequestNote(id, text); toast.success('Note enregistrée'); setDialog(null); })}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
