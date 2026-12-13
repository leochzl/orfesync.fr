'use client';
import { MoreHorizontal, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PosSale } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { cancelBlocker, cancelPosSale, paidCents, PAYMENT_LABEL, planCancelPosSale, ticketLabels } from '@/lib/domain/pos';
import { Button } from '@/components/ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { StatusPill } from '@/components/metal';
import { confirmDialog } from '@/components/ui/confirm';
import { cn, fmtDate, fmtTime, money } from '@/lib/utils';

/** Demande confirmation (conséquences décrites) puis annule le ticket : contre-mouvements, contre-écritures, recettes. */
export async function askCancelTicket(t: PosSale): Promise<boolean> {
  const store = db();
  const blocker = cancelBlocker(store, t);
  if (blocker) {
    toast.error(blocker);
    return false;
  }
  const plan = planCancelPosSale(store, t);
  const where = [...new Set(plan.pieces.map((p) => p.toName))];
  const n = plan.pieces.length;
  const partners = t.partnerTotalCents ?? 0;
  const description = [
    n ? `${n > 1 ? `Les ${n} pièces reviennent` : 'La pièce revient'} dans ${where.join(' et ') || 'le stock'}.` : '',
    plan.registry ? 'Une contre-écriture est ajoutée au livre de police.' : '',
    n ? `Le ticket reste, barré « Annulé » ; ${money(t.totalCents)} sortent des recettes à la date d’aujourd’hui (${PAYMENT_LABEL[t.method].toLowerCase()}).` : 'Le ticket reste, barré « Annulé ».',
    partners ? `Les ventes des partenaires (${money(partners)}) sortent de leurs relevés de stand.` : '',
    `${money(paidCents(t))} à rendre à la cliente.`,
    'Rien n’est effacé.',
  ].filter(Boolean).join(' ');
  if (!(await confirmDialog({ title: `Annuler le ticket ${t.number} ?`, description, confirmLabel: 'Annuler le ticket', cancelLabel: 'Garder', danger: true }))) return false;
  try {
    await cancelPosSale(store, t.id);
    toast.success(`Ticket ${t.number} annulé`);
    return true;
  } catch (e) {
    toast.error((e as Error).message);
    return false;
  }
}

/** Ligne de ticket (fiche salon, clôture de journée) : barrée et « Annulé » si annulée, sinon menu « … ». */
export function TicketRow({ ticket: t, showDate = true }: { ticket: PosSale; showDate?: boolean }) {
  const cancelled = !!t.cancelledAt;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 px-5 py-2 text-[13px]', cancelled && 'text-muted-foreground')}>
      <span className={cn('font-mono text-xs', cancelled && 'line-through')}>{t.number}</span>
      <span className="text-muted-foreground">{showDate ? `${fmtDate(t.at, 'd MMM')} ` : ''}{fmtTime(t.at)}</span>
      <span className={cn('min-w-0 flex-1 truncate', cancelled && 'line-through')}>{ticketLabels(t).join(', ')}</span>
      {cancelled && <span title={t.cancelReason ? `Motif : ${t.cancelReason}` : undefined}><StatusPill tone="neutral">Annulé le {fmtDate(t.cancelledAt!, 'd MMM')}</StatusPill></span>}
      <span>{PAYMENT_LABEL[t.method]}</span>
      <span className={cn('w-20 text-right font-mono', cancelled && 'line-through')} title={t.partnerTotalCents ? `Dont ${money(t.partnerTotalCents)} pour des partenaires` : undefined}>{money(paidCents(t))}</span>
      {cancelled ? <span className="size-8 pointer-coarse:size-11" aria-hidden /> : (
        <Menu>
          <MenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={`Actions du ticket ${t.number}`}><MoreHorizontal /></Button></MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={() => void askCancelTicket(t)} className="text-danger"><Undo2 /> Annuler le ticket</MenuItem>
          </MenuContent>
        </Menu>
      )}
    </div>
  );
}
