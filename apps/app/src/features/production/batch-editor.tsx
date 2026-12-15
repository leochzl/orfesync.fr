'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Minus, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatGrams } from '@orfesync/metals';
import { WORKSHOP, materialStock } from '@orfesync/stock';
import type { Material } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { removeWithUndo } from '@/lib/undo';
import { useById, useTable, useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { materialUnitCostCents } from '@/lib/domain/catalog';
import { refPrefixFor } from '@/lib/domain/pieces';
import { batchSummary, chosenPrice, draftErrors, saveBatchDraft, suggestFromBom, validateBatch, type BatchDraft } from '@/lib/domain/production';
import { MaterialQtyInput, useMaterialOptions } from '@/features/catalog/bom-editor';
import { MoneyInput } from '@/components/metal';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, Select, Switch, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { cn, money } from '@/lib/utils';

const hours = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`);
const qtyLabel = (m: Material | undefined, qty: number) => (m?.unit === 'mg' ? formatGrams(qty) : `${qty} ${m?.unit === 'cm' ? 'cm' : 'pce'}`);

/**
 * Saisie d'un lot de fabrication (docs/4_UI_UX.md §5.5) :
 * modèle → déclinaisons × quantités → matière pesée + fournitures → temps → coût de revient et prix → valider.
 */
export function BatchEditor({ initial, batchId, number }: { initial: BatchDraft; batchId?: string; number?: string }) {
  const router = useRouter();
  const w = useWorkshop();
  const { prices } = useMetalPrices();
  const models = useTable('models');
  const allVariants = useTable('variants');
  const movements = useTable('movements');
  const variantsById = useById('variants');
  const { options: materialOptions, byId: materials } = useMaterialOptions();
  const [d, setD] = useState<BatchDraft>(initial);
  // Tant que la matière et le temps n'ont pas été touchés, ils suivent la nomenclature × quantités.
  const touched = useRef({ materials: initial.materials.length > 0, labor: initial.laborMinutes > 0 });
  const [confirm, setConfirm] = useState(false);

  const model = models.find((m) => m.id === d.modelId);
  const variants = useMemo(() => allVariants.filter((v) => v.modelId === d.modelId && !v.deletedAt && !v.archived).sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true })), [allVariants, d.modelId]);
  const modelOptions = useMemo(() => models.filter((m) => !m.deletedAt && !m.archived).sort((a, b) => a.name.localeCompare(b.name, 'fr')).map((m) => ({ value: m.id, label: m.name, hint: m.collection })), [models]);

  const set = (patch: Partial<BatchDraft>) => setD((cur) => ({ ...cur, ...patch }));
  const qtyOf = (variantId: string) => d.lines.find((l) => l.variantId === variantId)?.qty ?? 0;
  const setQty = (variantId: string, qty: number) => {
    const q = Math.max(0, Math.round(qty) || 0);
    setD((cur) => {
      const lines = cur.lines.some((l) => l.variantId === variantId) ? cur.lines.map((l) => (l.variantId === variantId ? { ...l, qty: q } : l)) : [...cur.lines, { variantId, qty: q }];
      return { ...cur, lines };
    });
  };

  // Suggestion matière / temps d'après la nomenclature.
  useEffect(() => {
    if (!model) return;
    const s = suggestFromBom(model, d.lines, variantsById, materials, prices);
    setD((cur) => ({
      ...cur,
      ...(touched.current.materials ? {} : { materials: s.materials }),
      ...(touched.current.labor ? {} : { laborMinutes: s.laborMinutes }),
    }));
  }, [model, d.lines, variantsById, materials, prices]);

  const resuggest = () => {
    if (!model) return;
    const s = suggestFromBom(model, d.lines, variantsById, materials, prices);
    touched.current = { materials: false, labor: false };
    set(s);
  };
  const setMaterial = (i: number, patch: Partial<BatchDraft['materials'][number]>) => {
    touched.current.materials = true;
    setD((cur) => ({ ...cur, materials: cur.materials.map((m, k) => (k === i ? { ...m, ...patch } : m)) }));
  };

  const summary = useMemo(() => batchSummary(d, variantsById, materials, w.pricing), [d, variantsById, materials, w.pricing]);
  const errors = draftErrors(d, summary.units);
  const workshopStock = useMemo(() => {
    const active = movements.filter((m) => !m.deletedAt);
    return new Map(d.materials.map((m) => [m.materialId, materialStock(active, m.materialId, { locationId: WORKSHOP })]));
  }, [movements, d.materials]);

  const saveDraft = async () => {
    if (!d.modelId) return toast.error('Choisissez un modèle.');
    const id = await saveBatchDraft(db(), d, batchId);
    toast.success('Brouillon enregistré');
    if (!batchId) router.replace(`/fabrication/lot?id=${id}`);
  };
  // Brouillon : aucune pièce ni aucun mouvement, suppression sans question avec « Annuler » 8 s (docs/13 §1).
  const removeDraft = async () => {
    if (!batchId) return;
    await removeWithUndo('productionBatches', batchId, number ? `Brouillon ${number} supprimé.` : 'Brouillon supprimé.');
    router.push('/fabrication');
  };
  const validate = async () => {
    let r: Awaited<ReturnType<typeof validateBatch>>;
    try { r = await validateBatch(db(), d, { id: batchId, pricing: w.pricing, prices }); } catch (e) { toast.error((e as Error).message); return; }
    setConfirm(false);
    toast.success(`${r.pieceIds.length} ${d.series ? 'fiche(s) de série créée(s)' : `pièce${r.pieceIds.length > 1 ? 's' : ''} créée${r.pieceIds.length > 1 ? 's' : ''}`}`);
    router.replace(`/fabrication/lot?id=${r.batchId}&valide=1`);
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="1. Modèle et quantités" description={number ? `Brouillon ${number}` : 'Ce que vous fabriquez dans ce lot.'} />
        <CardBody className="space-y-4">
          <Field label="Modèle">
            <Select
              value={d.modelId}
              onValueChange={(modelId) => { touched.current = { materials: false, labor: false }; set({ modelId, lines: [], materials: [], laborMinutes: 0, priceChoice: {} }); }}
              options={modelOptions}
              placeholder="Choisir un modèle"
              emptyText="Aucun modèle"
            />
          </Field>
          {!modelOptions.length && <p className="text-[13px] text-muted-foreground">Créez d’abord un modèle dans <Link href="/modeles" className="text-primary-strong hover:underline">Modèles</Link>.</p>}
          {model && (
            <div className="divide-y border">
              {variants.map((v) => (
                <div key={v.id} className="flex items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{v.label}</p>
                    <p className="text-[12px] text-muted-foreground">{v.refWeightMg ? `réf. ${formatGrams(v.refWeightMg)}` : 'sans poids de référence'}</p>
                  </div>
                  <div className="flex items-center">
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Moins" onClick={() => setQty(v.id, qtyOf(v.id) - 1)}><Minus /></Button>
                    <Input inputMode="numeric" aria-label={`Quantité ${v.label}`} value={qtyOf(v.id) || ''} placeholder="0" onChange={(e) => setQty(v.id, Number(e.target.value))} className="w-14 text-center font-mono" />
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Plus" onClick={() => setQty(v.id, qtyOf(v.id) + 1)}><Plus /></Button>
                  </div>
                </div>
              ))}
              {!variants.length && <p className="px-3 py-3 text-[13px] text-muted-foreground">Ce modèle n’a pas de déclinaison. <Link href={`/modeles/fiche?id=${model.id}`} className="text-primary-strong hover:underline">En ajouter une</Link>.</p>}
            </div>
          )}
          {!w.preciousMetals && (
            <Switch checked={d.series} onCheckedChange={(series) => set({ series })} label="Série sans étiquette par pièce (une fiche par déclinaison, quantité suivie)" />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="2. Matière pesée et fournitures"
          description="Ce qui a réellement été utilisé pour tout le lot. Laissez vide pour enregistrer des pièces déjà faites sans sortir de matière."
          action={model && <Button size="sm" variant="ghost" onClick={resuggest}><Sparkles /> D’après la nomenclature</Button>}
        />
        <CardBody className="space-y-2">
          {d.materials.map((m, i) => {
            const mat = materials.get(m.materialId);
            const stock = workshopStock.get(m.materialId);
            const short = stock !== undefined && mat && m.qty > stock.qty;
            return (
              <div key={i} className="space-y-1">
                <div className="grid grid-cols-[1fr_7.5rem_7.5rem_auto] items-center gap-2 max-sm:grid-cols-[1fr_1fr_auto]">
                  <Select className="max-sm:col-span-3" value={m.materialId} onValueChange={(materialId) => setMaterial(i, { materialId, qty: 0, costPerUnitCents: materialUnitCostCents(materials.get(materialId), prices) })} options={materialOptions} placeholder="Matière" />
                  <MaterialQtyInput material={mat} value={m.qty} onChange={(qty) => setMaterial(i, { qty })} />
                  <div title={mat?.unit === 'mg' ? 'Coût du gramme' : 'Coût unitaire'}>
                    <MoneyInput valueCents={m.costPerUnitCents || undefined} onChangeCents={(c) => setMaterial(i, { costPerUnitCents: c ?? 0 })} />
                  </div>
                  <Button type="button" variant="ghost" size="icon" aria-label="Retirer" onClick={() => { touched.current.materials = true; set({ materials: d.materials.filter((_, k) => k !== i) }); }}><Trash2 /></Button>
                </div>
                <p className={cn('text-[12px] text-muted-foreground', short && 'text-warning')}>
                  {mat ? `${mat.unit === 'mg' ? 'Coût au gramme' : 'Coût unitaire'} · en stock à l’atelier : ${qtyLabel(mat, stock?.qty ?? 0)}` : ''}
                  {short && ' — plus que le stock calculé (achat non saisi ?)'}
                </p>
              </div>
            );
          })}
          <Button type="button" variant="outline" size="sm" onClick={() => { touched.current.materials = true; set({ materials: [...d.materials, { materialId: '', qty: 0, costPerUnitCents: 0 }] }); }}><Plus /> Ajouter une matière</Button>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="3. Temps et frais" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Temps passé (minutes, tout le lot)" hint={`${hours(d.laborMinutes)} à ${money(w.pricing.hourlyRateCents)}/h`}>
            <Input inputMode="numeric" className="text-right font-mono" value={d.laborMinutes || ''} placeholder="0" onChange={(e) => { touched.current.labor = true; set({ laborMinutes: Math.max(0, Math.round(Number(e.target.value)) || 0) }); }} />
          </Field>
          <Field label="Frais divers du lot" hint="Bain de polissage, envoi au doreur…">
            <MoneyInput valueCents={d.extraCostsCents || undefined} onChangeCents={(c) => set({ extraCostsCents: c ?? 0 })} />
          </Field>
          <Field label="Note"><Textarea className="min-h-9" value={d.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="4. Coût de revient et prix" description={`Coefficients de l’atelier : pro × ${String(w.pricing.coefPro).replace('.', ',')}, public × ${String(w.pricing.coefPublic).replace('.', ',')} (Réglages › Mes prix).`} />
        <CardBody className="space-y-4">
          {summary.cost ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  ['Matière', summary.cost.materialCents],
                  ['Fournitures', summary.cost.supplyCents],
                  ['Temps', summary.cost.laborCents],
                  ['Frais', summary.cost.flatCents],
                  ['Total du lot', summary.cost.totalCents],
                ].map(([l, v]) => (
                  <div key={l as string} className="border p-2.5">
                    <p className="text-[12px] text-muted-foreground">{l}</p>
                    <p className="font-mono tabular-nums">{money(v as number)}</p>
                  </div>
                ))}
              </div>
              <p className="text-[14px]">
                Coût de revient : <span className="font-mono font-semibold">{money(summary.cost.perUnitCents)}</span> par pièce ({summary.units} pièce{summary.units > 1 ? 's' : ''}, moyenne du lot).
              </p>
              {/* Téléphone : une ligne par déclinaison, le choix du prix dessous */}
              <ul className="-mx-5 divide-y border-y md:hidden">
                {summary.perVariant.map((row) => {
                  const v = variantsById.get(row.variantId);
                  return (
                    <li key={row.variantId} className="space-y-1.5 px-4 py-2.5">
                      <div className="flex items-baseline gap-3">
                        <p className="min-w-0 flex-1 truncate font-medium">{v?.label}</p>
                        <p className="shrink-0 font-mono text-[13px] tabular-nums">× {row.qty}</p>
                      </div>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-[12.5px]">
                        <dt className="text-muted-foreground">Calculé (pro / public)</dt>
                        <dd className="text-right font-mono tabular-nums">{money(row.computed.proCents)} / {money(row.computed.publicCents)}</dd>
                        <dt className="text-muted-foreground">Actuel (pro / public)</dt>
                        <dd className="text-right font-mono tabular-nums">{row.current.publicCents > 0 ? `${money(row.current.proCents)} / ${money(row.current.publicCents)}` : '—'}</dd>
                      </dl>
                      {row.alert && <p className="text-[11.5px] text-danger"><AlertTriangle className="mr-0.5 inline size-3" />sous le prix calculé de {String(row.alert.gapPct).replace('.', ',')} %</p>}
                      <NativeSelect aria-label={`Prix des pièces ${v?.label ?? ''}`} value={chosenPrice(d, row, v)} onChange={(e) => set({ priceChoice: { ...d.priceChoice, [row.variantId]: e.target.value as 'computed' | 'current' } })}>
                        <option value="computed">Prix calculé</option>
                        <option value="current" disabled={row.current.publicCents <= 0}>Prix actuel</option>
                      </NativeSelect>
                    </li>
                  );
                })}
              </ul>
              {/* iPad et ordinateur : tableau */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[560px] text-[13.5px]">
                  <thead className="border-y bg-muted/50 text-left text-[12px] text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Déclinaison</th>
                      <th className="px-3 py-2 text-right font-medium">Qté</th>
                      <th className="px-3 py-2 text-right font-medium">Calculé (pro / public)</th>
                      <th className="px-3 py-2 text-right font-medium">Actuel (pro / public)</th>
                      <th className="px-3 py-2 font-medium">Prix des pièces</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {summary.perVariant.map((row) => {
                      const v = variantsById.get(row.variantId);
                      return (
                        <tr key={row.variantId}>
                          <td className="px-3 py-2">{v?.label}</td>
                          <td className="px-3 py-2 text-right font-mono">{row.qty}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{money(row.computed.proCents)} / {money(row.computed.publicCents)}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.current.publicCents > 0 ? `${money(row.current.proCents)} / ${money(row.current.publicCents)}` : '—'}
                            {row.alert && <p className="font-sans text-[11.5px] text-danger"><AlertTriangle className="mr-0.5 inline size-3" />sous le prix calculé de {String(row.alert.gapPct).replace('.', ',')} %</p>}
                          </td>
                          <td className="px-3 py-2">
                            <NativeSelect value={chosenPrice(d, row, v)} onChange={(e) => set({ priceChoice: { ...d.priceChoice, [row.variantId]: e.target.value as 'computed' | 'current' } })}>
                              <option value="computed">Prix calculé</option>
                              <option value="current" disabled={row.current.publicCents <= 0}>Prix actuel</option>
                            </NativeSelect>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-[13px] text-muted-foreground">Indiquez les quantités pour voir le coût de revient.</p>
          )}
        </CardBody>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-1 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        {batchId && <Button variant="ghost" className="text-danger" onClick={removeDraft}><Trash2 /> Supprimer le brouillon</Button>}
        {errors.length > 0 && <p className="mr-auto text-[13px] text-muted-foreground">{errors[0]}</p>}
        <Button variant="outline" onClick={saveDraft} disabled={!d.modelId}>Enregistrer le brouillon</Button>
        <Button onClick={() => setConfirm(true)} disabled={errors.length > 0}>Valider le lot…</Button>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title="Valider le lot ?" description="Le journal ne se modifie pas : une erreur se corrigera en annulant le lot (contre-mouvements).">
          <div className="space-y-3 text-[14px]">
            <p>
              {d.series
                ? <>Crée <b>{summary.perVariant.length}</b> fiche{summary.perVariant.length > 1 ? 's' : ''} de série ({summary.units} pièces)</>
                : <>Crée <b>{summary.units}</b> pièce{summary.units > 1 ? 's' : ''} à l’atelier</>}
              {model && <>, références <span className="font-mono">{refPrefixFor(model)}-…</span></>}.
            </p>
            {d.materials.some((m) => m.qty > 0) ? (
              <div>
                <p>Sort de l’atelier :</p>
                <ul className="mt-1 list-inside list-disc text-muted-foreground">
                  {d.materials.filter((m) => m.qty > 0).map((m, i) => <li key={i}>{materials.get(m.materialId)?.name} : {qtyLabel(materials.get(m.materialId), m.qty)}</li>)}
                </ul>
              </div>
            ) : (
              <p className="text-muted-foreground">Aucune matière sortie du stock (pièces déjà faites).</p>
            )}
            {summary.cost && <p>Coût de revient : <span className="font-mono">{money(summary.cost.perUnitCents)}</span> par pièce.</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Revenir</Button>
            <Button onClick={validate}>Valider et créer les pièces</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
