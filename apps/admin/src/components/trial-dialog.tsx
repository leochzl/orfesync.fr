'use client';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { CalendarClock, Loader2 } from 'lucide-react';
import { setTrial } from '@/server/actions';
import { fmtDate } from '@/lib/utils';
import { trialText } from '@/lib/account';
import { Button } from './ui/button';
import { Field } from './ui/input';
import { Dialog, DialogContent, DialogTrigger } from './ui/overlay';
import { TrialPicker } from './trial-picker';
import { cn } from '@/lib/utils';

/** Modifier l'essai d'un compte : durée (essai en attente), prolonger, ou repartir de zéro. */
export function TrialDialog({ userId, pendingDays, currentEnd }: { userId: string; pendingDays: number | null; currentEnd: string | null }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'extend' | 'set'>(pendingDays ? 'set' : 'extend');
  const [days, setDays] = useState(pendingDays ?? 30);
  const [pending, start] = useTransition();
  const base = currentEnd && new Date(currentEnd) > new Date() ? new Date(currentEnd) : new Date();
  const preview = new Date((mode === 'extend' ? base : new Date()).getTime() + days * 864e5);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><CalendarClock /> Modifier l’essai</Button></DialogTrigger>
      <DialogContent title="Modifier l’essai gratuit" description={pendingDays ? `L’essai n’a pas encore démarré (${trialText(pendingDays)}) : il démarrera à la première connexion.` : currentEnd ? `Fin actuelle : ${fmtDate(currentEnd)}.` : undefined}>
        <div className="space-y-4">
          {!pendingDays && (
            <div className="grid grid-cols-2 gap-2">
              {([['extend', 'Prolonger', 'ajouter à la fin actuelle'], ['set', 'Nouvel essai', 'à partir d’aujourd’hui']] as const).map(([k, l, h]) => (
                <button key={k} type="button" onClick={() => setMode(k)} className={cn('border px-3 py-2.5 text-left', mode === k ? 'border-brand-400 bg-brand-50 shadow-[3px_3px_0_0_var(--brand-200)]' : 'border-foreground/15 hover:border-foreground/30')}>
                  <span className="block text-[14px] font-medium">{l}</span>
                  <span className="block text-[12px] text-muted-foreground">{h}</span>
                </button>
              ))}
            </div>
          )}
          <Field label={pendingDays ? 'Durée de l’essai' : mode === 'extend' ? 'Ajouter' : 'Durée'}><TrialPicker value={days} onChange={setDays} /></Field>
          <p className="border-l-2 border-brand-400 bg-brand-50/60 px-3 py-2 text-[13px]">
            {pendingDays ? <>Essai de <b>{trialText(days)}</b> à partir de la première connexion.</> : <>Nouvelle fin d’essai : <b>{fmtDate(preview)}</b>.</>}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>Annuler</Button>
            <Button disabled={pending} onClick={() => start(async () => {
              const r = await setTrial(userId, pendingDays ? 'set' : mode, days);
              if (r?.error) toast.error(r.error); else { toast.success('Essai mis à jour'); setOpen(false); }
            })}>{pending && <Loader2 className="animate-spin" />} Enregistrer</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
