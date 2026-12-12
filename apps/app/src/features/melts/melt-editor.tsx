'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Flame, Plus, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { finenessLabel, formatGrams, type Metal } from '@orfesync/metals';
import { WORKSHOP, materialStock } from '@orfesync/stock';
import type { MeltBatch } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { removeWithUndo } from '@/lib/undo';
import { useTable, useWorkshop } from '@/lib/hooks';
import { MELT_WARNING_LABEL, cancelMelt, meltErrors, meltStockShortfalls, meltSummary, saveMeltDraft, validateMelt, type MeltDraft, type MeltInput } from '@/lib/domain/melts';
import { defaultMaterialName } from '@/lib/domain/materials';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Select, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { FinenessSelect, MetalBadge, MetalSelect, WeightInput } from '@/components/metal';
import { ReasonDialog } from '@/features/materials/reason-dialog';
import { cn } from '@/lib/utils';

const toDraft = (b: MeltBatch): MeltDraft => ({ at: b.at, inputs: b.inputs, output: b.output, note: b.note });

/** Lot de fonte (docs/4_UI_UX.md §5.4) : entrées pesées → sortie → perte au feu → aperçu → validation. */
export function MeltEditor({ batch }: { batch: MeltBatch }) {
  const router = useRouter();
  const w = useWorkshop();
  const materials = useTable('materials');
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const [draft, setDraft] = useState<MeltDraft>(() => toDraft(batch));
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => { if (!dirty) setDraft(toDraft(batch)); }, [batch]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = batch.status === 'done';
  const update = (patch: Partial<MeltDraft>) => { setDraft((d) => ({ ...d, ...patch })); setDirty(true); };
  const setInput = (i: number, patch: Partial<MeltInput>) => update({ inputs: draft.inputs.map((x, n) => (n === i ? { ...x, ...patch } : x)) });

  const summary = useMemo(() => meltSummary(draft, w.maxMeltLossPct), [draft, w.maxMeltLossPct]);
  const metalMaterials = useMemo(() => materials.filter((m) => m.kind === 'metal' && m.metal && !m.archived), [materials]);
  const sourceOptions = useMemo(() => [
    ...metalMaterials.map((m) => ({ value: `m:${m.id}`, label: m.name, hint: `En stock : ${formatGrams(materialStock(movements, m.id, { locationId: WORKSHOP }).qty)}`, group: 'Matières' })),
    ...pieces.filter((p) => p.metal && p.fineness).map((p) => ({ value: `p:${p.id}`, label: `${p.ref} — ${p.label}`, hint: p.realWeightMg ? formatGrams(p.realWeightMg) : undefined, group: 'Pièces' })),
  ], [metalMaterials, pieces, movements]);

  const outputMetal: Metal | undefined = draft.output?.metal ?? draft.inputs[0]?.metal;
  const outputOptions = useMemo(() => {
    const o = draft.output;
    const auto = o?.metal ? `Créer « ${defaultMaterialName(o.metal, o.fineness, 'ingot')} »` : 'Lingot (créé à la validation)';
    const existingIngot = o ? metalMaterials.find((m) => m.metal === o.metal && m.fineness === o.fineness && m.form === 'ingot') : undefined;
    return [
      { value: '', label: existingIngot ? existingIngot.name : auto, hint: existingIngot ? 'Matière existante, choisie automatiquement' : undefined },
      ...metalMaterials.filter((m) => m.metal === o?.metal && m.fineness === o?.fineness && m.id !== existingIngot?.id).map((m) => ({ value: m.id, label: m.name })),
    ];
  }, [draft.output, metalMaterials]);

  const pickSource = (i: number, v: string) => {
    if (v.startsWith('m:')) {
      const m = materials.find((x) => x.id === v.slice(2));
      if (m) setInput(i, { materialId: m.id, pieceId: undefined, metal: m.metal!, fineness: m.fineness ?? 0 });
    } else if (v.startsWith('p:')) {
      const p = pieces.find((x) => x.id === v.slice(2));
      if (p) setInput(i, { pieceId: p.id, materialId: undefined, metal: p.metal!, fineness: p.fineness!, weightMg: p.realWeightMg ?? 0 });
    }
  };
  const addInput = () => update({ inputs: [...draft.inputs, { metal: outputMetal ?? 'ag', fineness: 0, weightMg: 0 }] });
  const setOutput = (patch: Partial<NonNullable<MeltDraft['output']>>) => {
    const base = draft.output ?? { materialId: '', metal: outputMetal ?? 'ag', fineness: summary?.averageInputFineness ?? draft.inputs[0]?.fineness ?? 0, weightMg: 0 };
    const next = { ...base, ...patch };
    if (patch.metal !== undefined || patch.fineness !== undefined) next.materialId = '';
    update({ output: next });
  };

  const save = async () => {
    try { await saveMeltDraft(draft, batch.id); setDirty(false); toast.success('Brouillon enregistré.'); } catch (e) { toast.error((e as Error).message); }
  };
  const tryValidate = () => {
    const errors = meltErrors(draft);
    if (errors.length) return toast.error(errors[0]);
    setPreview(true);
  };
  // Brouillon : rien n'est écrit au journal, suppression sans question avec « Annuler » 8 s (docs/13 §1).
  const removeDraft = async () => {
    if (batch.status !== 'draft') return;
    await removeWithUndo('meltBatches', batch.id, `Brouillon ${batch.number} supprimé.`);
    router.push('/fontes');
  };
  const shortfalls = preview ? meltStockShortfalls(db(), draft.inputs) : [];
  const inputLabel = (i: MeltInput) => i.materialId ? materials.find((m) => m.id === i.materialId)?.name ?? 'Matière' : pieces.find((p) => p.id === i.pieceId)?.ref ?? 'Pièce';

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Entrées" description="Ce qui part au creuset : chutes, vieux bijoux, pièces ratées. Pesez chaque entrée." icon={<Flame />} />
        <CardBody className="space-y-3">
          {draft.inputs.length === 0 && <p className="text-[13.5px] text-muted-foreground">Aucune entrée.</p>}
          {draft.inputs.map((inp, i) => {
            const value = inp.materialId ? `m:${inp.materialId}` : inp.pieceId ? `p:${inp.pieceId}` : '';
            return (
              <div key={i} className="grid items-end gap-3 border p-3 sm:grid-cols-[1fr_7rem_9rem_auto]">
                <Field label={`Entrée ${i + 1}`}>
                  {done ? <p className="py-2">{inputLabel(inp)}</p> : <Select value={value} onValueChange={(v) => pickSource(i, v)} options={sourceOptions} placeholder="Matière ou pièce" searchable />}
                </Field>
                <Field label="Titre"><div className="flex h-9 items-center pointer-coarse:h-11"><MetalBadge metal={inp.metal} fineness={inp.fineness || undefined} /></div></Field>
                <Field label="Pesée">{done ? <p className="py-2 text-right font-mono">{formatGrams(inp.weightMg)}</p> : <WeightInput valueMg={inp.weightMg || undefined} onChangeMg={(weightMg) => setInput(i, { weightMg: weightMg ?? 0 })} />}</Field>
                {!done && <Button size="icon" variant="ghost" aria-label="Retirer l’entrée" onClick={() => update({ inputs: draft.inputs.filter((_, n) => n !== i) })}><Trash2 /></Button>}
              </div>
            );
          })}
          {!done && <Button variant="outline" onClick={addInput}><Plus /> Ajouter une entrée</Button>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Sortie" description="Le lingot, le fil ou la plaque obtenus : forme, poids et titre." />
        <CardBody>
          {done && draft.output ? (
            <p className="text-[14px]">{materials.find((m) => m.id === draft.output!.materialId)?.name ?? finenessLabel(draft.output.metal, draft.output.fineness)} · <span className="font-mono">{formatGrams(draft.output.weightMg)}</span> · {draft.output.fineness} ‰</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[8rem_8rem_9rem_1fr]">
              <Field label="Métal"><MetalSelect value={draft.output?.metal ?? outputMetal} onChange={(metal) => setOutput({ metal })} /></Field>
              <Field label="Titre obtenu"><FinenessSelect key={draft.output?.metal ?? outputMetal} metal={draft.output?.metal ?? outputMetal} value={draft.output?.fineness || undefined} onChange={(fineness) => setOutput({ fineness: fineness ?? 0 })} /></Field>
              <Field label="Pesée"><WeightInput valueMg={draft.output?.weightMg || undefined} onChangeMg={(weightMg) => setOutput({ weightMg: weightMg ?? 0 })} /></Field>
              <Field label="Entre en stock comme"><Select value={draft.output?.materialId ?? ''} onValueChange={(materialId) => update({ output: { ...(draft.output ?? { metal: outputMetal ?? 'ag', fineness: 0, weightMg: 0 }), materialId } })} options={outputOptions} /></Field>
            </div>
          )}
        </CardBody>
      </Card>

      {summary && (
        <Card className={cn(summary.warnings.includes('loss_high') && 'border-danger/40')}>
          <CardHeader title="Perte au feu" description={`Seuil d’alerte : ${w.maxMeltLossPct} % (Réglages › Mes prix).`} />
          <CardBody className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Entrées" value={formatGrams(summary.inputWeightMg)} hint={`titre moyen ${summary.averageInputFineness} ‰`} />
              <Stat label="Sortie" value={formatGrams(draft.output!.weightMg)} hint={`${draft.output!.fineness} ‰`} />
              <Stat label="Perte" value={formatGrams(summary.lossMg)} tone={summary.warnings.includes('loss_high') ? 'danger' : undefined} hint={`${summary.lossPct.toFixed(1).replace('.', ',')} %`} />
              <Stat label="Perte de fin" value={formatGrams(summary.fineLossMg)} hint={`${formatGrams(summary.inputFineMg)} → ${formatGrams(summary.outputFineMg)}`} />
            </div>
            {summary.warnings.map((wa) => (
              <p key={wa} className={cn('flex gap-2 border p-3 text-[13px]', wa === 'loss_high' || wa === 'mixed_metals' ? 'border-danger/40 bg-danger-soft text-danger' : 'border-warning/40 bg-warning-soft')}>
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />{MELT_WARNING_LABEL[wa]}
              </p>
            ))}
          </CardBody>
        </Card>
      )}

      <Field label="Note">
        <Textarea rows={2} value={draft.note ?? ''} readOnly={done} onChange={(e) => update({ note: e.target.value })} placeholder="Chalumeau, borax, lingotière…" />
      </Field>

      <div className="no-print flex flex-wrap gap-2">
        {!done && <Button onClick={tryValidate}><Flame /> Valider la fonte</Button>}
        {!done && <Button variant="outline" onClick={save} disabled={!dirty}>Enregistrer le brouillon</Button>}
        {!done && <Button variant="ghost" className="text-danger sm:ml-auto" onClick={removeDraft}><Trash2 /> Supprimer le brouillon</Button>}
        {done && <Button variant="outline" className="text-danger" onClick={() => setCancelling(true)}><Undo2 /> Annuler la validation</Button>}
      </div>

      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent title="Valider la fonte" description="Les mouvements suivants seront écrits au journal (hors livre de police : la matière ne change pas de propriétaire).">
          <ul className="divide-y border text-[13.5px]">
            {draft.inputs.map((i, n) => (
              <li key={n} className="flex items-center gap-3 px-3 py-2"><span className="flex-1">Sort du stock : {inputLabel(i)}</span><span className="font-mono text-danger">−{formatGrams(i.weightMg)}</span></li>
            ))}
            {draft.output && <li className="flex items-center gap-3 px-3 py-2"><span className="flex-1">Entre en stock : {outputOptions.find((o) => o.value === draft.output!.materialId)?.label.replace(/^Créer « (.*) »$/, '$1')}</span><span className="font-mono text-success">+{formatGrams(draft.output.weightMg)}</span></li>}
          </ul>
          {summary && <p className="mt-3 text-[13.5px]">Perte au feu : <span className="font-mono">{formatGrams(summary.lossMg)}</span> ({summary.lossPct.toFixed(1).replace('.', ',')} %), gardée sur le lot.</p>}
          {shortfalls.map((s) => (
            <p key={s.input.materialId ?? s.input.pieceId} className="mt-3 flex gap-2 border border-warning/40 bg-warning-soft p-3 text-[13px]">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              {s.input.materialId ? `« ${inputLabel(s.input)} » : seulement ${formatGrams(s.availableMg)} en stock à l’atelier. Le stock deviendra négatif (achat ou stock de départ manquant ?).` : `La pièce ${inputLabel(s.input)} n’est pas à l’atelier.`}
            </p>
          ))}
          {summary?.warnings.length ? <p className="mt-3 text-[13px] text-danger">{summary.warnings.map((x) => MELT_WARNING_LABEL[x]).join(' ')}</p> : null}
          <DialogFooter className="mt-5">
            <Button variant="ghost" onClick={() => setPreview(false)}>Revenir</Button>
            <Button onClick={async () => {
              try {
                await validateMelt(batch.id, draft);
                setDirty(false);
                setPreview(false);
                toast.success('Fonte validée : mouvements écrits au journal.');
              } catch (e) { toast.error((e as Error).message); }
            }}>Valider</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReasonDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title="Annuler la validation"
        description="Chaque mouvement de la fonte reçoit un contre-mouvement ; le lot redevient un brouillon que vous pouvez corriger et valider à nouveau."
        confirmLabel="Annuler la validation"
        onConfirm={async (reason) => { await cancelMelt(batch.id, reason); setDirty(false); toast.success('Validation annulée : le lot est de nouveau en brouillon.'); }}
      />
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'danger' }) {
  return (
    <div className="border p-3">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className={cn('font-mono text-lg font-semibold tabular-nums', tone === 'danger' && 'text-danger')}>{value}</p>
      {hint && <p className="font-mono text-[11.5px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

