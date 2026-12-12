'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { Hammer, Plus } from 'lucide-react';
import { formatGrams } from '@orfesync/metals';
import type { ProductionBatch } from '@orfesync/db-local';
import { useById, useTable } from '@/lib/hooks';
import { PERIOD_KEYS, PERIOD_LABEL, batchDraftProgress, inPeriod, periodRange, type DraftProgress, type PeriodKey } from '@/lib/domain/atelier-views';
import { useUrlParam } from '@/lib/url-state';
import { useRememberList, useSetUrlParams } from '@/components/ui/list-tools';
import { DraftSteps } from '@/features/production/draft-steps';
import { StatusPill } from '@/components/metal';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { cn, fmtDate, money } from '@/lib/utils';

type Status = '' | 'brouillon' | 'valide' | 'annule';
type Row = { b: ProductionBatch; modelId: string; modelName: string; units: number; metalMg: number; progress: DraftProgress; text: string };

const hours = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}` : `${min} min`);

export default function Page() {
  return <Suspense><ProductionPage /></Suspense>;
}

/** Lots de fabrication : brouillons en tête avec leur avance, puis validés du plus récent au plus ancien. */
function ProductionPage() {
  useRememberList('/fabrication');
  const batches = useTable('productionBatches');
  const models = useById('models');
  const variants = useById('variants');
  const materials = useById('materials');
  const [status, setStatus] = useUrlParam<Status>('statut', '');
  const [modelFilter, setModel] = useUrlParam<string>('modele', '');
  const [period, setPeriod] = useUrlParam<PeriodKey>('periode', 'tout');
  const setParams = useSetUrlParams();
  const [q, setQ] = useState('');

  const all = useMemo<Row[]>(() => batches
    .filter((b) => !b.deletedAt)
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.at.localeCompare(a.at))
    .map((b) => {
      const modelId = b.modelId ?? variants.get(b.lines[0]?.variantId ?? '')?.modelId ?? '';
      const modelName = models.get(modelId)?.name ?? 'Modèle à choisir';
      return {
        b, modelId, modelName,
        units: b.lines.reduce((s, l) => s + l.qty, 0),
        metalMg: b.materialsUsed.filter((m) => materials.get(m.materialId)?.unit === 'mg').reduce((s, m) => s + m.qty, 0),
        progress: batchDraftProgress({ ...b, modelId }),
        text: [b.number, modelName, b.note, ...b.lines.map((l) => variants.get(l.variantId)?.label)].filter(Boolean).join(' '),
      };
    }), [batches, models, variants, materials]);

  const scoped = useMemo(() => { const r = periodRange(period); return all.filter((x) => inPeriod(x.b.at, r) && (!modelFilter || x.modelId === modelFilter)); }, [all, period, modelFilter]);
  const counts = useMemo(() => ({
    draft: scoped.filter((x) => x.b.status === 'draft').length,
    done: scoped.filter((x) => x.b.status === 'done' && !x.b.cancelledAt).length,
    cancelled: scoped.filter((x) => x.b.cancelledAt).length,
  }), [scoped]);
  const modelOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const x of all) if (x.modelId && !seen.has(x.modelId)) seen.set(x.modelId, x.modelName);
    return [...seen].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  }, [all]);
  const rows = useMemo(() => scoped.filter((x) => (
    status === 'brouillon' ? x.b.status === 'draft'
      : status === 'valide' ? x.b.status === 'done' && !x.b.cancelledAt
        : status === 'annule' ? !!x.b.cancelledAt
          : true
  ) && matches(x.text, q)), [scoped, status, q]);

  // Bilan des lots validés de la vue (annulés exclus).
  const totals = useMemo(() => {
    let n = 0, units = 0, minutes = 0, metalMg = 0;
    for (const x of rows) if (x.b.status === 'done' && !x.b.cancelledAt) { n++; units += x.units; minutes += x.b.laborMinutes; metalMg += x.metalMg; }
    return { n, units, minutes, metalMg };
  }, [rows]);

  const filtered = !!(status || modelFilter || period !== 'tout' || q.trim());
  const clear = () => { setParams({ statut: '', modele: '', periode: '' }); setQ(''); };
  const newHref = modelFilter ? `/fabrication/lot?modele=${modelFilter}` : '/fabrication/lot';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fabrication"
        description="Un lot = un modèle, ses déclinaisons, la matière pesée et le temps passé. Valider crée les pièces."
        actions={<Button asChild><Link href={newHref}><Plus /> Nouveau lot</Link></Button>}
      />
      <Card>
        {all.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b p-3 sm:px-5">
            <SearchInput value={q} onChange={setQ} placeholder="N°, modèle, déclinaison, note…" className="w-full sm:w-56" />
            <FilterChips<Status>
              label="Étape"
              value={status}
              onChange={(v) => setStatus(status === v ? '' : v)}
              options={[
                { value: '', label: 'Tous', count: scoped.length },
                { value: 'brouillon', label: 'Brouillons', count: counts.draft, tone: 'primary', title: 'Lots commencés, pas encore validés : aucune pièce créée' },
                { value: 'valide', label: 'Validés', count: counts.done },
                ...(counts.cancelled || status === 'annule' ? [{ value: 'annule' as const, label: 'Annulés', count: counts.cancelled }] : []),
              ]}
            />
            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              {modelOptions.length > 1 && (
                <NativeSelect aria-label="Modèle" searchable className="h-9 w-auto max-w-56 text-[13px] pointer-coarse:h-11" value={modelFilter} onChange={(e) => setModel(e.target.value)}>
                  <option value="">Tous les modèles</option>
                  {modelOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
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
            <EmptyState icon={<Hammer />} title="Aucun lot pour l’instant" description="Refaire un modèle qui marche = relancer un lot : « 6 triples liens, T52 à T58, 38 g d’argent 925 »." action={<Button asChild><Link href="/fabrication/lot"><Plus /> Premier lot</Link></Button>} />
          ) : (
            <EmptyState icon={<Hammer />} title={q.trim() ? 'Aucun résultat' : 'Rien dans ce filtre'} action={filtered ? <Button variant="outline" onClick={clear}>Effacer les filtres</Button> : undefined} />
          )
        ) : (
          <>
            <ul className="divide-y">
              {rows.map((x) => {
                const { b } = x;
                const cancelled = !!b.cancelledAt;
                return (
                  <li key={b.id}>
                    <Link href={`/fabrication/lot?id=${b.id}`} className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted/60 active:bg-muted/60 sm:px-5', cancelled && 'text-muted-foreground')}>
                      <span className="font-mono text-xs text-muted-foreground sm:w-36">{b.number}</span>
                      <span className="min-w-40 flex-1">
                        <span className={cn('font-medium', !x.modelId && 'text-muted-foreground')}>{x.modelName}</span>
                        {b.status === 'draft' && <DraftSteps progress={x.progress} className="mt-0.5 flex" />}
                      </span>
                      <span className="text-[13px] text-muted-foreground">
                        {fmtDate(b.at.slice(0, 10))}{x.units ? ` · ${x.units} pce${x.units > 1 ? 's' : ''}` : ''}{x.metalMg ? ` · ${formatGrams(x.metalMg)}` : ''}{b.laborMinutes ? ` · ${hours(b.laborMinutes)}` : ''}
                      </span>
                      {cancelled ? <StatusPill tone="danger">Annulé</StatusPill>
                        : b.status === 'draft' ? <StatusPill tone="warning">Brouillon</StatusPill>
                          : <span className="w-24 text-right font-mono text-[13px]">{b.costPerUnitCents !== undefined ? `${money(b.costPerUnitCents)}/pce` : ''}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t bg-muted/30 px-4 py-2.5 text-[12.5px] text-muted-foreground sm:px-5">
              <span>{rows.length} lot{rows.length > 1 ? 's' : ''}{filtered ? ' dans ce filtre' : ''}</span>
              {totals.n > 0 && <>
                <span><span className="font-mono text-foreground">{totals.units}</span> pièce{totals.units > 1 ? 's' : ''} fabriquée{totals.units > 1 ? 's' : ''} ({totals.n} lot{totals.n > 1 ? 's' : ''} validé{totals.n > 1 ? 's' : ''})</span>
                {totals.metalMg > 0 && <span>Métal utilisé <span className="font-mono text-foreground">{formatGrams(totals.metalMg)}</span></span>}
                {totals.minutes > 0 && <span>Temps passé <span className="font-mono text-foreground">{hours(totals.minutes)}</span></span>}
              </>}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
