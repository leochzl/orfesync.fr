'use client';
import { useActionState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Loader2, Send } from 'lucide-react';
import { replyTicket } from '@/server/actions';
import { Button } from './ui/button';
import { Textarea } from './ui/input';

/** Réponse à une demande de support : visible dans l'app + e-mail de notification à l'atelier. */
export function SupportReplyForm({ ticketId, firstName }: { ticketId: string; firstName: string }) {
  const [state, action, pending] = useActionState(replyTicket.bind(null, ticketId), undefined);
  const ref = useRef<HTMLFormElement>(null);
  const last = useRef(state);
  useEffect(() => {
    if (!state || state === last.current) return;
    last.current = state;
    if (state.error) toast.error(state.error);
    else if (state.ok) { toast.success('Réponse envoyée'); ref.current?.reset(); }
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <Textarea name="body" rows={6} required minLength={2} defaultValue={firstName ? `Bonjour ${firstName},\n\n` : ''} placeholder="Votre réponse…" />
      <p className="text-[12px] text-muted-foreground">Ne demandez jamais de mot de passe ni de données clientes : les données de l’atelier restent sur ses appareils.</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="submit" name="resolve" value="1" variant="outline" disabled={pending}>Répondre et clore</Button>
        <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : <Send />} Répondre</Button>
      </div>
    </form>
  );
}
