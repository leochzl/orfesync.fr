'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Flame, Plus } from 'lucide-react';
import { formatGrams, METAL_LABEL, type Metal } from '@orfesync/metals';
import type { MeltBatch } from '@orfesync/db-local';
import { useById, useTable, useWorkshop } from '@/lib/hooks';
import { meltSummary, saveMeltDraft } from '@/lib/domain/melts';
import { PERIOD_KEYS, PERIOD_LABEL, inPeriod, meltDraftProgress, periodRange, type DraftProgress, type PeriodKey } from '@/lib/domain/atelier-views';
import { useUrlParam } from '@/lib/url-state';
import { BackToList, useRememberList, useSetUrlParams } from '@/components/ui/list-tools';
import { DraftSteps } from '@/features/production/draft-steps';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { MetalBadge, StatusPill } from '@/components/metal';
import { cn, fmtDate } from '@/lib/utils';

type Status = '' | 'brouillon' | 'valide' | 'perte';
type Row = { b: MeltBatch; s: ReturnType<typeof meltSummary>; inMg: number; metal?: Metal; progress: DraftProgress; lossHigh: boolean; text: string };

const pct = (v: number) => `${v.toFixed(1).replace('.', ',')} %`;

export default function Page() {
  return <Suspense><MeltsPage /></Suspense>;
}

/** Fontes : brouillons en tête avec leur avance, puis lots validés et leur perte au feu. */
function MeltsPage() {
  const router = useRouter();
  useRememberList('/fontes');
  const w = useWorkshop();
  const batches = useTable('meltBatches');
  const materials = useById('materials');
  const pieces = useById('pieces');
  const [status, setStatus] = useUrlParam<Status>('statut', '');
  const [metal, setMetal] = useUrlParam<Metal | ''>('metal', '');
  const [period, setPeriod] = useUrlParam<PeriodKey>('periode', 'tout');
  const setParams = useSetUrlParams();
  const [q, setQ] = useState('');

  const all = useMemo<Row[]>(() => [...batches]
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.at.localeCompare(a.at))
    .map((b) => {
      const s = meltSummary(b, w.maxMeltLossPct);
      const names = b.inputs.map((i) => (i.materialId ? materials.get(i.materialId)?.name : i.pieceId ? pieces.get(i.pieceId)?.ref : undefined));
      return {
        b, s,
        inMg: b.inputs.reduce((t, i) => t + i.weightMg, 0),
        metal: b.output?.metal ?? b.inputs[0]?.metal,
        progress: meltDraftProgress(b),
        lossHigh: b.status === 'done' && !!s?.warnings.includes('loss_high'),
        text: [b.number, b.note, ...names, b.output && materials.get(b.output.materialId)?.name].filter(Boolean).join(' '),
      };
    }), [batches, w.maxMeltLossPct, materials, pieces]);

  const scoped = useMemo(() => { const r = periodRange(period); return all.filter((x) => inPeriod(x.b.at, r) && (!metal || x.metal === metal)); }, [all, period, metal]);
  const counts = useMemo(() => ({ draft: scoped.filter((x) => x.b.status === 'draft').length, done: scoped.filter((x) => x.b.status === 'done').length, loss: scoped.filter((x) => x.lossHigh).length }), [scoped]);
  const metals = useMemo(() => [...new Set(all.map((x) => x.metal).filter(Boolean) as Metal[])], [all]);
  const rows = useMemo(() => scoped.filter((x) => (status === 'brouillon' ? x.b.status === 'draft' : status === 'valide' ? x.b.status === 'done' : status === 'perte' ? x.lossHigh : true) && matches(x.text, q)), [scoped, status, q]);

  // Bilan des lots validés de la vue : la perte au feu cumulée est ce que Juliette surveille.
  const totals = useMemo(() => {
    let inMg = 0, outMg = 0, lossMg = 0, n = 0;
    for (const x of rows) if (x.b.status === 'done' && x.s) { n++; inMg += x.s.inputWeightMg; outMg += x.b.output?.weightMg ?? 0; lossMg += x.s.lossMg; }
    return { n, inMg, outMg, lossMg, lossPct: inMg ? (lossMg / inMg) * 100 : 0 };
  }, [rows]);

  const create = async () => {
    const id = await saveMeltDraft({ at: new Date().toISOString(), inputs: [] });
    router.push(`/fontes/lot?id=${id}`);
  };
  const filtered = !!(status || metal || period !== 'tout' || q.trim());
  const clear = () => { setParams({ statut: '', metal: '', periode: '' }); setQ(''); };
  const statusPill = (x: Row) => (x.b.status === 'done' ? <StatusPill tone="success">Validé</StatusPill> : <StatusPill tone="warning">Brouillon</StatusPill>);
  const loss = (x: Row) => (x.s ? `${formatGrams(x.s.lossMg)} · ${pct(x.s.lossPct)}` : '—');

  return (
    <div className="space-y-5">
      <BackToList path="/matieres" label="Matières" />
      <PageHeader title="Fontes" description="Refondre chutes et vieux bijoux en lingot, fil ou plaque. La perte au feu est calculée à chaque lot." actions={<Button onClick={create}><Plus /> Nouveau lot</Button>} />
      <Card>
        {all.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b p-3 sm:px-5">
            <SearchInput value={q} onChange={setQ} placeholder="N°, matière, pièce, note…" className="w-full sm:w-56" />
            <FilterChips<Status>
              label="Étape"
              value={status}
              onChange={(v) => setStatus(status === v ? '' : v)}
              options={[
                { value: '', label: 'Tous', count: scoped.length },
                { value: 'brouillon', label: 'Brouillons', count: counts.draft, tone: 'primary', title: 'Lots commencés, pas encore validés : rien n’est écrit au journal' },
                { value: 'valide', label: 'Validés', count: counts.done },
                ...(counts.loss || status === 'perte' ? [{ value: 'perte' as const, label: 'Perte élevée', count: counts.loss, tone: 'danger' as const, title: `Perte au feu au-dessus de votre seuil (${w.maxMeltLossPct} %)` }] : []),
              ]}
            />
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              {metals.length > 1 && (
                <NativeSelect aria-label="Métal" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={metal} onChange={(e) => setMetal(e.target.value as Metal | '')}>
                  <option value="">Tous les métaux</option>
                  {metals.map((m) => <option key={m} value={m}>{METAL_LABEL[m]}</option>)}
                </NativeSelect>
              )}
              <NativeSelect aria-label="Période" className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={period} onChange={(e) => setPeriod(e.target.value as PeriodKey)}>
                {PERIOD_KEYS.map((k) => <option key={k} value={k}>{PERIOD_LABEL[k]}</option>)}
              </NativeSelect>
            </div>
          </div>
        )}
        {rows.length === 0 ? (
          all.length === 0 ? (
            <EmptyState icon={<Flame />} title="Aucun lot de fonte" description="Un lot : les entrées pesées, la sortie pesée et son titre. Valider écrit les mouvements ; la perte au feu reste sur le lot." action={<Button variant="outline" onClick={create}><Plus /> Premier lot</Button>} />
          ) : (
            <EmptyState icon={<Flame />} title={q.trim() ? 'Aucun résultat' : 'Rien dans ce filtre'} action={filtered ? <Button variant="outline" onClick={clear}>Effacer les filtres</Button> : undefined} />
          )
        ) : (
          <>
            {/* Téléphone : cartes */}
            <ul className="divide-y md:hidden">
              {rows.map((x) => (
                <li key={x.b.id}>
                  <Link href={`/fontes/lot?id=${x.b.id}`} className="block px-4 py-3 active:bg-muted/60">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12.5px]">{x.b.number}</span>
                      {statusPill(x)}
                      {x.b.output ? <MetalBadge metal={x.b.output.metal} fineness={x.b.output.fineness || undefined} /> : x.metal && <MetalBadge metal={x.metal} />}
                      <span className="ml-auto text-[12.5px] text-muted-foreground">{fmtDate(x.b.at, 'd MMM yyyy')}</span>
                    </div>
                    {x.b.status === 'draft'
                      ? <DraftSteps progress={x.progress} className="mt-1.5" />
                      : <p className={cn('mt-1 font-mono text-[12.5px] tabular-nums text-muted-foreground', x.lossHigh && 'font-semibold text-danger')}>{formatGrams(x.inMg)} → {x.b.output?.weightMg ? formatGrams(x.b.output.weightMg) : '—'} · perte {loss(x)}</p>}
                  </Link>
                </li>
              ))}
            </ul>
            {/* iPad et ordinateur : tableau */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-[13.5px]">
                <thead className="border-b text-left text-[12px] text-muted-foreground">
                  <tr>
                    <th className="px-5 py-2 font-medium">N°</th>
                    <th className="hidden px-3 py-2 font-medium lg:table-cell">Date</th>
                    <th className="px-3 py-2 font-medium">Étape</th>
                    <th className="px-3 py-2 font-medium">Sortie</th>
                    <th className="px-3 py-2 text-right font-medium">Entrées</th>
                    <th className="px-3 py-2 text-right font-medium">Sortie</th>
                    <th className="px-5 py-2 text-right font-medium">Perte au feu</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((x) => (
                    <tr key={x.b.id} className="cursor-pointer hover:bg-muted/50" onClick={() => router.push(`/fontes/lot?id=${x.b.id}`)}>
                      <td className="whitespace-nowrap px-5 py-2.5 font-mono text-[12.5px]"><Link href={`/fontes/lot?id=${x.b.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{x.b.number}</Link><span className="block font-sans text-[12px] text-muted-foreground lg:hidden">{fmtDate(x.b.at, 'dd/MM/yyyy')}</span></td>
                      <td className="hidden whitespace-nowrap px-3 py-2.5 lg:table-cell">{fmtDate(x.b.at, 'dd/MM/yyyy')}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">{statusPill(x)}{x.b.status === 'draft' && <DraftSteps progress={x.progress} />}</div>
                      </td>
                      <td className="px-3 py-2.5">{x.b.output ? <MetalBadge metal={x.b.output.metal} fineness={x.b.output.fineness || undefined} /> : '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{x.inMg ? formatGrams(x.inMg) : '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{x.b.output?.weightMg ? formatGrams(x.b.output.weightMg) : '—'}</td>
                      <td className={cn('whitespace-nowrap px-5 py-2.5 text-right font-mono tabular-nums', x.lossHigh && 'font-semibold text-danger')}>{loss(x)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/30 px-4 py-2.5 text-[12.5px] text-muted-foreground sm:px-5">
              <span>{rows.length} lot{rows.length > 1 ? 's' : ''}{filtered ? ' dans ce filtre' : ''}</span>
              {totals.n > 0 && <>
                <span>{totals.n} validé{totals.n > 1 ? 's' : ''} : entrées <span className="font-mono text-foreground">{formatGrams(totals.inMg)}</span> → sorties <span className="font-mono text-foreground">{formatGrams(totals.outMg)}</span></span>
                <span>Perte au feu <span className={cn('font-mono text-foreground', totals.lossPct > w.maxMeltLossPct && 'text-danger')}>{formatGrams(totals.lossMg)} · {pct(totals.lossPct)}</span>{metal ? '' : metals.length > 1 ? ' (tous métaux)' : ''}</span>
              </>}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
