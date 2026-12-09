'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Flame, Plus } from 'lucide-react';
import { formatGrams } from '@orfesync/metals';
import { useTable, useWorkshop } from '@/lib/hooks';
import { meltSummary, saveMeltDraft } from '@/lib/domain/melts';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MetalBadge, StatusPill } from '@/components/metal';
import { cn, fmtDate } from '@/lib/utils';

/** Fontes : lots en brouillon et validés, perte au feu de chacun. */
export default function MeltsPage() {
  const router = useRouter();
  const w = useWorkshop();
  const batches = useTable('meltBatches');
  const rows = useMemo(() => [...batches].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.at.localeCompare(a.at)).map((b) => ({ b, s: meltSummary(b, w.maxMeltLossPct) })), [batches, w.maxMeltLossPct]);

  const create = async () => {
    const id = await saveMeltDraft({ at: new Date().toISOString(), inputs: [] });
    router.push(`/fontes/lot?id=${id}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Fontes" description="Refondre chutes et vieux bijoux en lingot, fil ou plaque. La perte au feu est calculée à chaque lot." actions={<Button onClick={create}><Plus /> Nouveau lot</Button>} />
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Flame />} title="Aucun lot de fonte" description="Un lot : les entrées pesées, la sortie pesée et son titre. Valider écrit les mouvements." action={<Button variant="outline" onClick={create}><Plus /> Premier lot</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-[13.5px]">
              <thead className="border-b text-left text-[12px] text-muted-foreground">
                <tr>
                  <th className="px-5 py-2 font-medium">N°</th>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Statut</th>
                  <th className="px-3 py-2 font-medium">Sortie</th>
                  <th className="px-3 py-2 text-right font-medium">Entrées</th>
                  <th className="px-3 py-2 text-right font-medium">Sortie</th>
                  <th className="px-5 py-2 text-right font-medium">Perte au feu</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map(({ b, s }) => (
                  <tr key={b.id} className="cursor-pointer hover:bg-muted/50" onClick={() => router.push(`/fontes/lot?id=${b.id}`)}>
                    <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12.5px]"><Link href={`/fontes/lot?id=${b.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{b.number}</Link></td>
                    <td className="whitespace-nowrap px-3 py-2.5">{fmtDate(b.at, 'dd/MM/yyyy')}</td>
                    <td className="px-3 py-2.5">{b.status === 'done' ? <StatusPill tone="success">Validé</StatusPill> : <StatusPill tone="warning">Brouillon</StatusPill>}</td>
                    <td className="px-3 py-2.5">{b.output ? <MetalBadge metal={b.output.metal} fineness={b.output.fineness || undefined} /> : '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{formatGrams(b.inputs.reduce((t, i) => t + i.weightMg, 0))}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{b.output?.weightMg ? formatGrams(b.output.weightMg) : '—'}</td>
                    <td className={cn('whitespace-nowrap px-5 py-2.5 text-right font-mono tabular-nums', s?.warnings.includes('loss_high') && 'font-semibold text-danger')}>{s ? `${formatGrams(s.lossMg)} · ${s.lossPct.toFixed(1).replace('.', ',')} %` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
