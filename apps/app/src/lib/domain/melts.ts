import { meltResult, type Fineness, type Metal, type MeltResult, type Mg } from '@orfesync/metals';
import { OUTSIDE, WORKSHOP, materialStock, pieceQty } from '@orfesync/stock';
import type { Id, LocalStore, MeltBatch } from '@orfesync/db-local';
import { db } from '../data';
import { ensureBaseLocations, writeMovements, type NewMovement } from './journal';
import { nextDocNumber } from './numbering';
import { ensureMetalMaterial, reverseInBatch } from './materials';

/**
 * Lots de fonte (docs/4_UI_UX.md §5.4, docs/3_DB_SCHEMA.md §2.4) : brouillon modifiable, puis validation qui écrit
 * `melt_in` (atelier → hors stock) pour chaque entrée et `melt_out` (hors stock → atelier) pour le lingot.
 * La perte au feu = Σ entrées − sortie reste sur le lot (pas de mouvement `melt_loss`). Hors livre de police.
 */

export type MeltInput = MeltBatch['inputs'][number];
/** Sortie en brouillon. `materialId` vide = matière « lingot » du métal et du titre, trouvée ou créée à la validation. */
export interface MeltOutputDraft {
  materialId: Id | '';
  metal: Metal;
  fineness: Fineness;
  weightMg: Mg;
}

export interface MeltDraft {
  at: string;
  inputs: MeltInput[];
  output?: MeltOutputDraft;
  note?: string;
}

/** Bilan (perte au feu, titre moyen, avertissements) ; null tant que le lot est incomplet. */
export function meltSummary(batch: Pick<MeltDraft, 'inputs' | 'output'>, maxLossPct: number): MeltResult | null {
  const inputs = batch.inputs.filter((i) => i.weightMg > 0);
  if (!inputs.length || !batch.output || !(batch.output.weightMg > 0)) return null;
  return meltResult(inputs, batch.output, { maxLossPct });
}

export const MELT_WARNING_LABEL: Record<NonNullable<MeltResult['warning']>, string> = {
  mixed_metals: 'Métaux différents dans un même lot : fondez l’or et l’argent séparément.',
  weight_gain: 'La sortie pèse plus que les entrées : vérifiez les pesées.',
  fineness_gain: 'Le titre obtenu dépasse le titre moyen des entrées : vérifiez le titre (affinage ?).',
  loss_high: 'Perte au feu supérieure à votre seuil d’alerte.',
};

/** Erreurs bloquantes pour la validation. */
export function meltErrors(batch: MeltDraft): string[] {
  const e: string[] = [];
  if (!batch.inputs.length) e.push('Ajoutez au moins une entrée.');
  batch.inputs.forEach((i, n) => {
    if (!i.materialId && !i.pieceId) e.push(`Entrée ${n + 1} : choisissez une matière ou une pièce.`);
    if (!(i.weightMg > 0)) e.push(`Entrée ${n + 1} : pesée manquante.`);
    if (!i.fineness) e.push(`Entrée ${n + 1} : titre manquant.`);
  });
  if (!batch.output) e.push('Indiquez la sortie (poids et titre obtenus).');
  else {
    if (!(batch.output.weightMg > 0)) e.push('Pesée de la sortie manquante.');
    if (!batch.output.fineness) e.push('Titre de la sortie manquant.');
  }
  return e;
}

/** Entrées qui dépassent le stock disponible à l'atelier (avertissement, pas un blocage : stock non saisi au départ). */
export function meltStockShortfalls(store: LocalStore, inputs: MeltInput[]): { input: MeltInput; availableMg: number }[] {
  const movements = store.all('movements');
  const wanted = new Map<string, number>();
  for (const i of inputs) if (i.materialId) wanted.set(i.materialId, (wanted.get(i.materialId) ?? 0) + i.weightMg);
  const out: { input: MeltInput; availableMg: number }[] = [];
  for (const i of inputs) {
    if (i.materialId) {
      const available = materialStock(movements, i.materialId, { locationId: WORKSHOP }).qty;
      if ((wanted.get(i.materialId) ?? 0) > available && !out.some((o) => o.input.materialId === i.materialId)) out.push({ input: i, availableMg: available });
    } else if (i.pieceId && pieceQty(movements, i.pieceId, WORKSHOP) < 1) out.push({ input: i, availableMg: 0 });
  }
  return out;
}

const toStored = (d: MeltDraft): Pick<MeltBatch, 'at' | 'inputs' | 'output' | 'note'> => ({
  at: d.at,
  inputs: d.inputs,
  output: d.output as MeltBatch['output'],
  note: d.note?.trim() || undefined,
});

/** Crée ou met à jour un brouillon. Renvoie l'id du lot. */
export async function saveMeltDraft(draft: MeltDraft, id?: string): Promise<string> {
  const store = db();
  if (id) {
    const cur = store.get('meltBatches', id);
    if (!cur) throw new Error('Lot introuvable.');
    if (cur.status !== 'draft') throw new Error('Ce lot est validé : annulez-le pour le modifier.');
    await store.update('meltBatches', id, toStored(draft));
    return id;
  }
  const rec = await store.insert('meltBatches', { ...toStored(draft), number: nextDocNumber(store, 'FON', new Date(draft.at)), status: 'draft', movementIds: [] });
  return rec.id;
}

export async function deleteMeltDraft(id: string): Promise<void> {
  const store = db();
  const cur = store.get('meltBatches', id);
  if (!cur) return;
  if (cur.status !== 'draft') throw new Error('Un lot validé ne se supprime pas : annulez-le.');
  await store.remove('meltBatches', id);
}

/** Valide le lot : enregistre le brouillon puis écrit les mouvements dans le même lot atomique. */
export async function validateMelt(id: string, draft: MeltDraft): Promise<void> {
  const errors = meltErrors(draft);
  if (errors.length) throw new Error(errors.join(' '));
  const store = db();
  const cur = store.get('meltBatches', id);
  if (!cur) throw new Error('Lot introuvable.');
  if (cur.status !== 'draft') throw new Error('Ce lot est déjà validé.');
  const at = new Date().toISOString();
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    const out = draft.output!;
    const outputMaterialId = out.materialId || ensureMetalMaterial(b, store, out.metal, out.fineness, 'ingot');
    const list: NewMovement[] = draft.inputs.map((i) => ({
      nature: 'melt_in', ...(i.materialId ? { materialId: i.materialId, qty: i.weightMg } : { pieceId: i.pieceId, qty: 1 }),
      weightMg: i.weightMg, metal: i.metal, fineness: i.fineness, fromLocationId: WORKSHOP, toLocationId: OUTSIDE, docType: 'melt', docId: id, at,
    }));
    list.push({ nature: 'melt_out', materialId: outputMaterialId, qty: out.weightMg, weightMg: out.weightMg, metal: out.metal, fineness: out.fineness, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, docType: 'melt', docId: id, at });
    const movements = writeMovements(b, list, at);
    b.update('meltBatches', id, { ...toStored(draft), output: { ...out, materialId: outputMaterialId }, status: 'done', movementIds: movements.map((m) => m.id) });
  });
}

/** Annule un lot validé : contre-mouvements, puis retour en brouillon (corriger et valider à nouveau). */
export async function cancelMelt(id: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error('Indiquez le motif de l’annulation.');
  const store = db();
  const cur = store.get('meltBatches', id);
  if (!cur) throw new Error('Lot introuvable.');
  if (cur.status !== 'done') throw new Error('Ce lot n’est pas validé.');
  await store.batch((b) => {
    reverseInBatch(b, store, cur.movementIds, reason);
    const note = [cur.note, `Validation annulée le ${new Date().toLocaleDateString('fr-FR')} : ${reason.trim()}`].filter(Boolean).join('\n');
    b.update('meltBatches', id, { status: 'draft', movementIds: [], note });
  });
}
