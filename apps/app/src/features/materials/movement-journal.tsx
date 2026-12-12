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
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { MetalBadge, StatusPill } from '@/components/metal';
import { useUrlParam } from '@/lib/url-state';
import { DIRECTION_LABEL, PERIOD_KEYS, PERIOD_LABEL, inPeriod, movementDirection, periodRange, type MovementDirection, type PeriodKey } from '@/lib/domain/atelier-views';
import { cn, fmtDate, fmtTime, money } from '@/lib/utils';
import { MOVEMENT_LABEL, docHref, formatQty, locationLabel } from './labels';
import { ReasonDialog } from './reason-dialog';
import { useSetUrlParams } from '@/components/ui/list-tools';

/**
 * Journal des mouvements d'une matière, le plus récent en haut. Correction = contre-mouvement motivé.
 * Filtres gardés dans l'URL (`?sens=` entrées / sorties / transferts / corrections, `?periode=`), solde de la vue en pied.
 * À monter sous <Suspense> (useSearchParams).
 */
export function MovementJournal({ material, movements }: { material: Material; movements: MovementRecord[] }) {
  const locations = useById('locations');
  const counterparties = useById('counterparties');
  const [target, setTarget] = useState<MovementRecord | null>(null);
  const rows = useMemo(() => [...movements].sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)), [movements]);
  const reversedBy = useMemo(() => new Map(movements.filter((m) => m.reverses).map((m) => [m.reverses!, m])), [movements]);
  const [dir, setDir] = useUrlParam<MovementDirection | ''>('sens', '');
  const [period, setPeriod] = useUrlParam<PeriodKey>('periode', 'tout');
  const setParams = useSetUrlParams();
  const inRange = useMemo(() => { const r = periodRange(period); return rows.filter((m) => inPeriod(m.at, r)); }, [rows, period]);
  const counts = useMemo(() => {
    const c: Record<MovementDirection, number> = { in: 0, out: 0, internal: 0, correction: 0 };
    for (const m of inRange) c[movementDirection(m)]++;
    return c;
  }, [inRange]);
  const shown = useMemo(() => (dir ? inRange.filter((m) => movementDirection(m) === dir) : inRange), [inRange, dir]);
  // Solde de la vue (hors transferts internes, qui ne changent pas le stock total).
  const net = useMemo(() => shown.reduce((s, m) => s + (m.fromLocationId === OUTSIDE ? m.qty : m.toLocationId === OUTSIDE ? -m.qty : 0), 0), [shown]);

  if (!rows.length) return <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aucun mouvement pour l’instant : un achat, une fonte, une fabrication ou un inventaire en écrira un.</p>;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-t px-3 py-3 sm:px-5">
        <FilterChips<MovementDirection | ''>
          label="Sens des mouvements"
          value={dir}
          onChange={(v) => setDir(dir === v ? '' : v)}
          options={[
            { value: '', label: 'Tous', count: inRange.length },
            ...(Object.keys(DIRECTION_LABEL) as MovementDirection[]).filter((k) => counts[k] > 0 || dir === k).map((k) => ({ value: k, label: DIRECTION_LABEL[k], count: counts[k] })),
          ]}
        />
        <NativeSelect aria-label="Période" className="h-9 w-auto text-[13px] sm:ml-auto pointer-coarse:h-11" value={period} onChange={(e) => setPeriod(e.target.value as PeriodKey)}>
          {PERIOD_KEYS.map((k) => <option key={k} value={k}>{PERIOD_LABEL[k]}</option>)}
        </NativeSelect>
      </div>
      {shown.length === 0 ? (
        <div className="border-t px-5 py-8 text-center text-sm text-muted-foreground">
          <p>Aucun mouvement dans ce filtre.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setParams({ sens: '', periode: '' })}>Effacer les filtres</Button>
        </div>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-t text-[13.5px]">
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
            {shown.map((m) => {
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
      )}
      {shown.length > 0 && (
        <p className="flex flex-wrap gap-x-4 border-t bg-muted/30 px-5 py-2.5 text-[12.5px] text-muted-foreground">
          <span>{shown.length} mouvement{shown.length > 1 ? 's' : ''}{dir || period !== 'tout' ? ' dans ce filtre' : ''}</span>
          {net !== 0 && <span>Solde <span className={cn('font-mono', net > 0 ? 'text-success' : 'text-danger')}>{net > 0 ? '+' : '−'}{formatQty(material.unit, Math.abs(net))}</span></span>}
        </p>
      )}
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
