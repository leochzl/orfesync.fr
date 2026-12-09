'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { OUTSIDE } from '@orfesync/stock';
import type { Material, MovementRecord } from '@orfesync/db-local';
import { useById } from '@/lib/hooks';
import { canReverse, correctMovements } from '@/lib/domain/materials';
import { Button } from '@/components/ui/button';
import { MetalBadge, StatusPill } from '@/components/metal';
import { cn, fmtDate, fmtTime, money } from '@/lib/utils';
import { MOVEMENT_LABEL, docHref, formatQty, locationLabel } from './labels';
import { ReasonDialog } from './reason-dialog';

/** Journal des mouvements d'une matière, le plus récent en haut. Correction = contre-mouvement motivé. */
export function MovementJournal({ material, movements }: { material: Material; movements: MovementRecord[] }) {
  const locations = useById('locations');
  const counterparties = useById('counterparties');
  const [target, setTarget] = useState<MovementRecord | null>(null);
  const rows = useMemo(() => [...movements].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)), [movements]);
  const reversedBy = useMemo(() => new Map(movements.filter((m) => m.reverses).map((m) => [m.reverses!, m])), [movements]);

  if (!rows.length) return <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aucun mouvement pour l’instant.</p>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-[13.5px]">
          <thead className="border-b text-left text-[12px] text-muted-foreground">
            <tr>
              <th className="px-5 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Mouvement</th>
              <th className="px-3 py-2 font-medium">De → vers</th>
              <th className="px-3 py-2 text-right font-medium">Quantité</th>
              <th className="px-3 py-2 text-right font-medium">Prix</th>
              <th className="px-5 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((m) => {
              const entering = m.fromLocationId === OUTSIDE;
              const leaving = m.toLocationId === OUTSIDE;
              const sign = m.reverses ? (entering ? '+' : leaving ? '−' : '') : entering ? '+' : leaving ? '−' : '';
              const cancelled = reversedBy.has(m.id);
              const href = docHref(m.docType, m.docId);
              const cp = m.counterpartyId ? counterparties.get(m.counterpartyId) : undefined;
              return (
                <tr key={m.id} className={cn(cancelled && 'text-muted-foreground line-through decoration-foreground/30')}>
                  <td className="whitespace-nowrap px-5 py-2.5 align-top font-mono text-[12.5px] tabular-nums">{fmtDate(m.at, 'dd/MM/yyyy')} <span className="text-muted-foreground">{fmtTime(m.at)}</span></td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium no-underline">{MOVEMENT_LABEL[m.nature]}</span>
                      {m.reverses && <StatusPill tone="warning">Contre-mouvement</StatusPill>}
                      {cancelled && <StatusPill tone="neutral" className="no-underline">Annulé</StatusPill>}
                      {m.clientOwned && <StatusPill tone="primary">Propriété cliente</StatusPill>}
                      {m.metal && m.fineness !== material.fineness && <MetalBadge metal={m.metal} fineness={m.fineness} />}
                    </div>
                    {(m.note || cp) && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{[cp && [cp.firstName, cp.name].filter(Boolean).join(' '), m.note].filter(Boolean).join(' · ')}</p>}
                    {href && <Link href={href} className="text-[12.5px] text-primary-strong hover:underline">Voir le document</Link>}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[12.5px] text-muted-foreground">{locationLabel(locations, m.fromLocationId)} → {locationLabel(locations, m.toLocationId)}</td>
                  <td className={cn('whitespace-nowrap px-3 py-2.5 text-right align-top font-mono tabular-nums', !cancelled && sign === '+' && 'text-success', !cancelled && sign === '−' && 'text-danger')}>{sign}{formatQty(material.unit, m.qty)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right align-top font-mono tabular-nums">{m.totalPriceCents !== undefined ? money(m.totalPriceCents) : ''}</td>
                  <td className="px-5 py-2.5 text-right align-top">
                    {canReverse(m, movements) && m.docType !== 'melt' && (
                      <Button size="sm" variant="ghost" title="Corriger par un contre-mouvement" onClick={() => setTarget(m)}><Undo2 /> Corriger</Button>
                    )}
                    {canReverse(m, movements) && m.docType === 'melt' && href && (
                      <Button asChild size="sm" variant="ghost"><Link href={href}>Corriger depuis le lot</Link></Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ReasonDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title="Corriger ce mouvement"
        description="Un contre-mouvement annule celui-ci (et son écriture au livre de police s’il y en a une). Saisissez ensuite le bon mouvement."
        preview={target && <span>{MOVEMENT_LABEL[target.nature]} du {fmtDate(target.at, 'dd/MM/yyyy')} · <span className="font-mono">{formatQty(material.unit, target.qty)}</span></span>}
        confirmLabel="Écrire le contre-mouvement"
        onConfirm={async (reason) => {
          await correctMovements([target!.id], reason);
          toast.success('Contre-mouvement écrit.');
        }}
      />
    </>
  );
}
