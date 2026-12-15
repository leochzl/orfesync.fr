'use client';
import { useMemo, useState } from 'react';
import { BookLock, Download, FileDown, Loader2, Maximize2, Printer, ShieldAlert, ShieldCheck, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { finenessLabel, formatGrams, type Metal } from '@orfesync/metals';
import { METAL_LABELS, NATURE_LABELS, PAYMENT_LABELS, entryNumber, mergeSeries, paramsAt, reversedIds, toCsv, totalsByMetal, verifyChain, type RegistryEntry } from '@orfesync/registry';
import { useData } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { registryEntries } from '@/lib/domain/registry';
import { reverseRegistryEntry } from '@/lib/domain/materials';
import { workshopName } from '@/lib/domain/workshop';
import { downloadBlob, downloadText } from '@/lib/download';
import { Card, CardBody, CardHeader, EmptyState } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DateInput, Field, NativeSelect } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useSetUrlParams, useUrlParam } from '@/lib/url-state';
import { StatusPill } from '@/components/metal';
import { ReasonDialog } from '@/features/materials/reason-dialog';
import { cn, fmtDate, money, today } from '@/lib/utils';

const REASON_LABEL = { hash: 'une écriture a été modifiée après coup', link: 'une écriture manque ou a été insérée', sequence: 'la numérotation n’est pas continue' } as const;

/** Livre de police (docs/6_REGISTRES_LEGAUX.md §2.4) : lecture, contrôle de chaîne, totaux, export, contre-écriture. */
export function PoliceTab() {
  const store = useData((s) => s.store);
  const setParams = useSetUrlParams();
  const rows = useTable('registry');
  const w = useWorkshop();
  const entries = useMemo(() => (store ? registryEntries(store) : []), [store, rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const check = useMemo(() => verifyChain(entries), [entries]);
  const reversed = useMemo(() => reversedIds(entries), [entries]);
  const numberById = useMemo(() => new Map(entries.map((e) => [e.id, entryNumber(e)])), [entries]);

  // Période et sens dans l'adresse (?du=&au=&sens=&metal=) : le retour arrière et un lien retrouvent la même vue (docs/13_ERGONOMIE.md §2).
  const [from, setFrom] = useUrlParam<string>('du', '');
  const [to, setTo] = useUrlParam<string>('au', '');
  const [sens, setSens] = useUrlParam<'tout' | 'entrees' | 'sorties'>('sens', 'tout');
  const direction: '' | 'in' | 'out' = sens === 'entrees' ? 'in' : sens === 'sorties' ? 'out' : '';
  const [metalRaw, setMetal] = useUrlParam<string>('metal', '');
  const metal = metalRaw as '' | Metal;
  const [q, setQ] = useState('');
  const [target, setTarget] = useState<RegistryEntry | null>(null);
  const [control, setControl] = useState(false);

  // Période, métal et recherche d'abord (compteurs des pastilles Entrées / Sorties), puis le sens.
  const scoped = useMemo(() => entries.filter((e) =>
    (!from || e.at.slice(0, 10) >= from) && (!to || e.at.slice(0, 10) <= to) && (!metal || e.metal === metal) &&
    (!q.trim() || matches(`${entryNumber(e)} ${e.counterparty.name} ${e.designation} ${e.docRef ?? ''} ${e.hallmarks ?? ''} ${NATURE_LABELS[e.nature]}`, q))), [entries, from, to, metal, q]);
  const filtered = useMemo(() => mergeSeries(direction ? scoped.filter((e) => e.direction === direction) : scoped), [scoped, direction]);
  const dirCounts = useMemo(() => ({ in: scoped.filter((e) => e.direction === 'in').length, out: scoped.filter((e) => e.direction === 'out').length }), [scoped]);
  const isFiltered = !!(from || to || direction || metal || q.trim());
  const clear = () => { setParams({ du: null, au: null, sens: null, metal: null }); setQ(''); };
  const preset = (p: string) => {
    const t = today();
    const y = Number(t.slice(0, 4));
    const m = t.slice(0, 7);
    const lastMonth = new Date(Date.UTC(y, Number(t.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
    const end = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const r: Record<string, [string, string]> = {
      mois: [`${m}-01`, end(m)], 'mois-dernier': [`${lastMonth}-01`, end(lastMonth)],
      annee: [`${y}-01-01`, `${y}-12-31`], 'annee-derniere': [`${y - 1}-01-01`, `${y - 1}-12-31`], tout: ['', ''],
    };
    const [a, b] = r[p] ?? ['', ''];
    setParams({ du: a || null, au: b || null });
  };
  const totals = useMemo(() => Object.entries(totalsByMetal(filtered)), [filtered]);
  const params = paramsAt(today());
  const metals = useMemo(() => [...new Set(entries.map((e) => e.metal))], [entries]);

  const [pdfBusy, setPdfBusy] = useState(false);
  const exportPdf = async () => {
    setPdfBusy(true);
    try {
      const { renderPolicePdf } = await import('./police-pdf');
      const scope = [
        from || to ? `Période ${from ? `du ${fmtDate(from, 'dd/MM/yyyy')}` : ''}${to ? ` au ${fmtDate(to, 'dd/MM/yyyy')}` : ''}`.trim() : '',
        direction ? (direction === 'in' ? 'Entrées' : 'Sorties') : '',
        metal ? METAL_LABELS[metal] : '',
        q.trim() ? `« ${q.trim()} »` : '',
      ].filter(Boolean).join(' · ');
      downloadBlob(`livre-de-police-${today()}.pdf`, await renderPolicePdf({ entries: filtered, all: entries, workshop: w, scope, paramsFrom: params.effectiveFrom }));
    } catch (e) {
      toast.error(`PDF impossible : ${(e as Error).message}`);
    } finally {
      setPdfBusy(false);
    }
  };

  const exportCsv = () => {
    downloadText(`livre-de-police-${today()}.csv`, toCsv(filtered));
    toast.success(`${filtered.length} écriture${filtered.length > 1 ? 's' : ''} exportée${filtered.length > 1 ? 's' : ''}.`);
  };

  const table = (readOnly: boolean) => (
    <>
    {/* Téléphone : lignes compactes (l'impression et l'iPad gardent le tableau complet) */}
    <ul className="divide-y md:hidden print:hidden">
      {filtered.map((e) => {
        const cancelled = reversed.has(e.id);
        return (
          <li key={e.id} className={cn('px-4 py-2.5 text-[13px]', cancelled && 'text-muted-foreground', e.reverses && 'bg-warning-soft/40')}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[12px] tabular-nums text-muted-foreground">{entryNumber(e)} · {fmtDate(e.at, 'dd/MM/yyyy HH:mm')}</p>
                <p className="font-medium">{e.direction === 'in' ? 'Entrée' : 'Sortie'} · {NATURE_LABELS[e.nature]}</p>
                <p className={cn('[overflow-wrap:anywhere]', cancelled && 'line-through decoration-foreground/30')}>{e.designation}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono tabular-nums">{formatGrams(e.weightMg)}</p>
                <p className="text-[12px] text-muted-foreground">{finenessLabel(e.metal, e.fineness)}</p>
                {e.priceCents !== undefined && <p className="font-mono text-[12px] tabular-nums">{money(e.priceCents)}</p>}
              </div>
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground [overflow-wrap:anywhere]">
              {e.counterparty.name}
              {e.counterparty.idDocument && <> · pièce n° <span className="font-mono">{e.counterparty.idDocument.number}</span></>}
              {e.payment && <> · {PAYMENT_LABELS[e.payment]}</>}
              {e.docRef && <> · <span className="font-mono">{e.docRef}</span></>}
            </p>
            {e.hallmarks && <p className="text-[12px] text-muted-foreground">Poinçons : {e.hallmarks}</p>}
            {(e.reverses || cancelled || (!readOnly && !e.reverses && !cancelled)) && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {e.reverses && <StatusPill tone="warning">Annule {numberById.get(e.reverses) ?? 'une écriture'}</StatusPill>}
                {cancelled && <StatusPill>Annulée</StatusPill>}
                {!readOnly && !e.reverses && !cancelled && <Button size="sm" variant="ghost" className="-mr-2 ml-auto" title="Contre-écriture" onClick={() => setTarget(e)}><Undo2 /> Annuler</Button>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
    {/* iPad, ordinateur et impression : tableau. iPad (< xl) : date sous le n°, sens avec la nature, document sous le prix, pour tenir sans défilement. Impression et grand écran : toutes les colonnes. */}
    <div className="hidden overflow-x-auto md:block print:block">
      <table className="w-full text-[13px] xl:min-w-[960px] print:min-w-[960px]">
        <thead className="border-b text-left text-[11.5px] text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">N°</th>
            <th className="hidden xl:table-cell print:table-cell px-2 py-2 font-medium">Date</th>
            <th className="hidden xl:table-cell print:table-cell px-2 py-2 font-medium">Sens</th>
            <th className="px-2 py-2 font-medium">Nature / désignation</th>
            <th className="px-2 py-2 font-medium">Métal</th>
            <th className="px-2 py-2 text-right font-medium">Poids</th>
            <th className="px-2 py-2 font-medium">Contrepartie</th>
            <th className="px-2 py-2 text-right font-medium">Prix</th>
            <th className="hidden xl:table-cell print:table-cell px-2 py-2 font-medium">Document</th>
            {!readOnly && <th className="px-4 py-2" />}
          </tr>
        </thead>
        <tbody className="divide-y">
          {filtered.map((e) => {
            const cancelled = reversed.has(e.id);
            return (
              <tr key={e.id} className={cn('align-top', cancelled && 'text-muted-foreground', e.reverses && 'bg-warning-soft/40')}>
                <td className="whitespace-nowrap px-4 py-2 font-mono">{entryNumber(e)}<span className="xl:hidden print:hidden block text-[12px] tabular-nums text-muted-foreground">{fmtDate(e.at, 'dd/MM/yyyy HH:mm')}</span></td>
                <td className="hidden xl:table-cell print:table-cell whitespace-nowrap px-2 py-2 font-mono tabular-nums">{fmtDate(e.at, 'dd/MM/yyyy HH:mm')}</td>
                <td className="hidden xl:table-cell print:table-cell px-2 py-2">{e.direction === 'in' ? 'Entrée' : 'Sortie'}</td>
                <td className="px-2 py-2">
                  <p className="font-medium"><span className="xl:hidden print:hidden">{e.direction === 'in' ? 'Entrée' : 'Sortie'} · </span>{NATURE_LABELS[e.nature]}</p>
                  <p className={cn(cancelled && 'line-through decoration-foreground/30')}>{e.designation}</p>
                  {e.hallmarks && <p className="text-[12px] text-muted-foreground">Poinçons : {e.hallmarks}</p>}
                  {e.reverses && <StatusPill tone="warning" className="mt-0.5">Annule {numberById.get(e.reverses) ?? 'une écriture'}</StatusPill>}
                  {cancelled && <StatusPill className="mt-0.5">Annulée</StatusPill>}
                </td>
                <td className="whitespace-nowrap px-2 py-2">{finenessLabel(e.metal, e.fineness)}</td>
                <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{formatGrams(e.weightMg)}</td>
                <td className="px-2 py-2">
                  <p>{e.counterparty.name}</p>
                  {e.counterparty.address && <p className="text-[12px] text-muted-foreground">{e.counterparty.address}</p>}
                  {e.counterparty.idDocument && <p className="text-[12px] text-muted-foreground">Pièce n° <span className="font-mono">{e.counterparty.idDocument.number}</span></p>}
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums">{e.priceCents !== undefined ? money(e.priceCents) : ''}{e.payment && <p className="font-sans text-[12px] text-muted-foreground">{PAYMENT_LABELS[e.payment]}</p>}{e.docRef && <p className="xl:hidden print:hidden text-[12px] text-muted-foreground">{e.docRef}</p>}</td>
                <td className="hidden xl:table-cell print:table-cell whitespace-nowrap px-2 py-2 font-mono text-[12px]">{e.docRef ?? ''}</td>
                {!readOnly && (
                  <td className="px-2 py-2 text-right xl:px-4">
                    {!e.reverses && !cancelled && <Button size="sm" variant="ghost" title="Contre-écriture" aria-label="Annuler (contre-écriture)" onClick={() => setTarget(e)}><Undo2 /><span className="hidden xl:inline">Annuler</span></Button>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="text-[13px]">
        <p className="font-semibold">{workshopName(w)}</p>
        {w.siret && <p>SIRET <span className="font-mono">{w.siret}</span></p>}
        {w.declarationExistence?.number && <p>Déclaration d’existence n° <span className="font-mono">{w.declarationExistence.number}</span>{w.declarationExistence.date ? ` du ${fmtDate(w.declarationExistence.date, 'dd/MM/yyyy')}` : ''}</p>}
        {w.assayOffice && <p>Bureau de garantie : {w.assayOffice}</p>}
        {(w.hallmark?.symbol || w.hallmark?.letters) && <p>Poinçon de maître : {[w.hallmark.symbol, w.hallmark.letters].filter(Boolean).join(' · ')}</p>}
      </div>
      <ChainBadge check={check} count={entries.length} />
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="no-print border border-warning/40 bg-warning-soft p-3 text-[13px]">
        Le livre se remplit tout seul à partir de vos achats, réceptions, envois à la garantie et ventes de métal précieux. Règles appliquées : paramètres provisoires du {fmtDate(params.effectiveFrom, 'd MMMM yyyy')}, <strong>à faire valider par votre bureau de garantie</strong>. Ce n’est pas un avis juridique.
      </p>

      <Card>
        <CardBody className="pt-4">{header}</CardBody>
      </Card>

      {totals.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {totals.map(([m, t]) => (
            <Card key={m} className="p-4 text-[13px]">
              <p className="font-medium">{METAL_LABELS[m as Metal]}</p>
              <div className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 font-mono tabular-nums">
                <span className="font-sans text-muted-foreground">Entrées</span><span className="text-right">{formatGrams(t!.in.weightMg)} <span className="text-muted-foreground">({formatGrams(t!.in.fineWeightMg)} fin)</span></span>
                <span className="font-sans text-muted-foreground">Sorties</span><span className="text-right">{formatGrams(t!.out.weightMg)} <span className="text-muted-foreground">({formatGrams(t!.out.fineWeightMg)} fin)</span></span>
                <span className="font-sans text-muted-foreground">Solde</span><span className="text-right font-semibold">{formatGrams(t!.net.weightMg)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader title="Écritures" icon={<BookLock />} description="Jamais modifiées : une erreur se corrige par une contre-écriture, les deux restent visibles."
          action={<div className="no-print flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={exportPdf} disabled={!filtered.length || pdfBusy}>{pdfBusy ? <Loader2 className="animate-spin" /> : <FileDown />} Exporter PDF</Button>
            <Button size="sm" variant="outline" onClick={exportCsv} disabled={!filtered.length}><Download /> CSV</Button>
            <Button size="sm" variant="outline" onClick={() => window.print()} disabled={!filtered.length}><Printer /> Imprimer</Button>
            <Button size="sm" variant="outline" onClick={() => setControl(true)} disabled={!entries.length}><Maximize2 /> Mode contrôle</Button>
          </div>} />
        {entries.length > 0 && (
          <div className="no-print grid gap-3 border-t px-3 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <FilterChips label="Sens" value={sens} onChange={setSens} options={[
                { value: 'tout', label: 'Tout', count: scoped.length },
                { value: 'entrees', label: 'Entrées', count: dirCounts.in },
                { value: 'sorties', label: 'Sorties', count: dirCounts.out },
              ]} />
              <SearchInput value={q} onChange={setQ} placeholder="N°, contrepartie, objet, document…" className="w-full sm:ml-auto sm:w-72" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Période">
                <NativeSelect value="" onChange={(e) => { if (e.target.value) preset(e.target.value); }}>
                  <option value="">{from || to ? 'Personnalisée' : 'Tout le livre'}</option>
                  <option value="mois">Ce mois-ci</option>
                  <option value="mois-dernier">Le mois dernier</option>
                  <option value="annee">Cette année</option>
                  <option value="annee-derniere">L’année dernière</option>
                  {(from || to) && <option value="tout">Tout le livre</option>}
                </NativeSelect>
              </Field>
              <Field label="Du"><DateInput value={from} onValueChange={(v: string) => setFrom(v)} /></Field>
              <Field label="Au"><DateInput value={to} onValueChange={(v: string) => setTo(v)} /></Field>
              <Field label="Métal">
                <NativeSelect value={metal} onChange={(e) => setMetal(e.target.value)}>
                  <option value="">Tous</option>
                  {metals.map((m) => <option key={m} value={m}>{METAL_LABELS[m]}</option>)}
                </NativeSelect>
              </Field>
            </div>
            <p className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-muted-foreground">
              <span>{filtered.length} écriture{filtered.length > 1 ? 's' : ''}{isFiltered ? ` sur ${entries.length}` : ''} · les exports et l’impression reprennent cette vue</span>
              {isFiltered && <button type="button" onClick={clear} className="text-primary-strong hover:underline pointer-coarse:min-h-11">Effacer les filtres</button>}
            </p>
          </div>
        )}
        {filtered.length === 0
          ? <EmptyState icon={<BookLock />} title={entries.length ? 'Aucune écriture pour ces filtres' : 'Livre vide'} description={entries.length ? undefined : 'Il se remplit tout seul : la première écriture apparaîtra avec votre premier achat de métal précieux, rachat ou envoi à la garantie.'} action={entries.length ? <Button size="sm" variant="outline" onClick={clear}>Effacer les filtres</Button> : undefined} />
          : <div className="border-t">{table(false)}</div>}
      </Card>

      {control && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-surface">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
            <p className="display min-w-0 text-[20px]">Livre de police — consultation</p>
            <Button variant="ghost" onClick={() => setControl(false)}><X /> Quitter</Button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-5 max-md:px-0">
            <div className="mb-4 max-md:px-4">{header}</div>
            {table(true)}
          </div>
        </div>
      )}

      <ReasonDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title="Contre-écriture"
        description="L’écriture reste au livre ; une contre-écriture l’annule. Si le mouvement de stock correspondant est encore actif, il est annulé en même temps (contre-mouvement)."
        preview={target && <span><span className="font-mono">{entryNumber(target)}</span> · {target.designation} · <span className="font-mono">{formatGrams(target.weightMg)}</span></span>}
        confirmLabel="Écrire la contre-écriture"
        onConfirm={async (reason) => {
          await reverseRegistryEntry(target!.id, reason);
          toast.success('Contre-écriture ajoutée au livre.');
        }}
      />
    </div>
  );
}

function ChainBadge({ check, count }: { check: ReturnType<typeof verifyChain>; count: number }) {
  if (!count) return null;
  if (check.ok) return <span className="inline-flex items-center gap-1.5 border border-success/30 bg-success-soft px-2.5 py-1 text-[13px] font-medium text-success"><ShieldCheck className="size-4" /> Chaîne vérifiée · {count} écriture{count > 1 ? 's' : ''}</span>;
  return (
    <span className="inline-flex max-w-md items-start gap-1.5 border border-danger/30 bg-danger-soft px-2.5 py-1 text-[13px] text-danger">
      <ShieldAlert className="mt-0.5 size-4 shrink-0" />
      <span><strong>Chaîne rompue</strong> à l’écriture {check.series}-{check.seq} : {REASON_LABEL[check.reason]}. Écrivez-nous avant tout contrôle.</span>
    </span>
  );
}
