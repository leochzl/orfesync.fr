import { batchCost, computePrice, priceAlert, type BatchCost, type PriceSource, type PricingSettings } from '@orfesync/metals';
import { OUTSIDE, WORKSHOP, pieceLocation, pieceQty, reverseMovement, type Movement } from '@orfesync/stock';
import type { LocalStore, Material, Model, ProductionBatch, Variant } from '@orfesync/db-local';
import { costLine, effectiveBom, effectiveLabor, materialUnitCostCents, variantTitle } from './catalog';
import { ensureBaseLocations, journal, writeMovements, type NewMovement } from './journal';
import { nextDocNumber } from './numbering';
import { movementMetal, pieceRefs, refPrefixFor } from './pieces';

/** Lot de fabrication en cours de saisie (docs/4_UI_UX.md §5.5). */
export interface BatchDraft {
  modelId: string;
  lines: { variantId: string; qty: number }[];
  /** Matière pesée (mg) et fournitures (unités) réellement utilisées ; coût unitaire en centimes (par g ou par unité). */
  materials: { materialId: string; qty: number; costPerUnitCents: number }[];
  /** Temps passé pour tout le lot (minutes). */
  laborMinutes: number;
  extraCostsCents: number;
  /** Série non suivie à l'unité (fantaisie) : une fiche par déclinaison, sans étiquette par pièce. */
  series: boolean;
  /** Prix donné aux pièces, par déclinaison : calculé à partir du lot, ou prix actuel de la déclinaison. */
  priceChoice: Record<string, 'computed' | 'current'>;
  note?: string;
}

export const emptyDraft = (modelId = ''): BatchDraft => ({ modelId, lines: [], materials: [], laborMinutes: 0, extraCostsCents: 0, series: false, priceChoice: {} });

/** Brouillon enregistré → saisie. */
export function draftFromBatch(batch: ProductionBatch, variants: ReadonlyMap<string, Variant>): BatchDraft {
  const modelId = batch.modelId ?? variants.get(batch.lines[0]?.variantId ?? '')?.modelId ?? '';
  return {
    modelId,
    lines: batch.lines.map((l) => ({ ...l })),
    materials: batch.materialsUsed.map((m) => ({ ...m })),
    laborMinutes: batch.laborMinutes,
    extraCostsCents: batch.extraCostsCents,
    series: !!batch.series,
    priceChoice: {},
    note: batch.note,
  };
}

/**
 * Matière et temps suggérés d'après les nomenclatures des déclinaisons × quantités,
 * à remplacer par la pesée réelle (« 38 g d'argent 925 utilisés »).
 */
export function suggestFromBom(
  model: Model,
  lines: BatchDraft['lines'],
  variants: ReadonlyMap<string, Variant>,
  materials: ReadonlyMap<string, Material>,
  prices: PriceSource,
): Pick<BatchDraft, 'materials' | 'laborMinutes'> {
  const qtyBy = new Map<string, number>();
  let labor = 0;
  for (const l of lines) {
    if (l.qty <= 0) continue;
    const v = variants.get(l.variantId);
    for (const b of effectiveBom(model, v)) qtyBy.set(b.materialId, (qtyBy.get(b.materialId) ?? 0) + b.qty * l.qty);
    labor += effectiveLabor(model, v) * l.qty;
  }
  return {
    materials: [...qtyBy].map(([materialId, qty]) => ({ materialId, qty, costPerUnitCents: materialUnitCostCents(materials.get(materialId), prices) })),
    laborMinutes: labor,
  };
}

export interface BatchSummary {
  units: number;
  cost: BatchCost | null;
  perVariant: {
    variantId: string;
    qty: number;
    computed: { proCents: number; publicCents: number };
    current: { proCents: number; publicCents: number };
    alert: null | { gapCents: number; gapPct: number };
  }[];
}

/** Coût de revient du lot (par pièce : moyenne du lot) et prix calculés (coefficients de l'atelier). */
export function batchSummary(draft: BatchDraft, variants: ReadonlyMap<string, Variant>, materials: ReadonlyMap<string, Material>, pricing: PricingSettings): BatchSummary {
  const lines = draft.lines.filter((l) => l.qty > 0);
  const units = lines.reduce((s, l) => s + l.qty, 0);
  if (units < 1) return { units: 0, cost: null, perVariant: [] };
  const cost = batchCost({
    lines: [
      ...draft.materials.filter((m) => m.qty > 0).map((m) => costLine(materials.get(m.materialId), m.qty, m.costPerUnitCents)),
      ...(draft.extraCostsCents > 0 ? [{ kind: 'flat' as const, amountCents: draft.extraCostsCents }] : []),
    ],
    laborMinutes: draft.laborMinutes,
    hourlyRateCents: pricing.hourlyRateCents,
    units,
  });
  const computed = computePrice(cost.perUnitCents, pricing);
  return {
    units,
    cost,
    perVariant: lines.map((l) => {
      const v = variants.get(l.variantId);
      const current = { proCents: v?.priceProCents ?? 0, publicCents: v?.pricePublicCents ?? 0 };
      return { variantId: l.variantId, qty: l.qty, computed, current, alert: current.publicCents > 0 ? priceAlert(current.publicCents, computed.publicCents) : null };
    }),
  };
}

/** Prix retenu pour les pièces d'une déclinaison : choix explicite, sinon calculé si la déclinaison est en mode calculé ou sans prix. */
export function chosenPrice(draft: BatchDraft, row: BatchSummary['perVariant'][number], variant: Variant | undefined): 'computed' | 'current' {
  const c = draft.priceChoice[row.variantId];
  if (c) return c;
  return !variant || variant.priceMode === 'computed' || row.current.publicCents <= 0 ? 'computed' : 'current';
}

/** Contrôles avant validation (messages en français). */
export function draftErrors(draft: BatchDraft, units: number): string[] {
  const e: string[] = [];
  if (!draft.modelId) e.push('Choisissez un modèle.');
  if (units < 1) e.push('Indiquez au moins une pièce.');
  if (draft.lines.some((l) => !Number.isInteger(l.qty) || l.qty < 0)) e.push('Les quantités sont des nombres entiers.');
  if (draft.materials.some((m) => !Number.isInteger(m.qty) || m.qty < 0)) e.push('Quantité de matière invalide.');
  return e;
}

function batchRecord(draft: BatchDraft) {
  return {
    modelId: draft.modelId,
    lines: draft.lines.filter((l) => l.qty > 0),
    materialsUsed: draft.materials.filter((m) => m.qty > 0),
    laborMinutes: draft.laborMinutes,
    extraCostsCents: draft.extraCostsCents,
    series: draft.series,
    note: draft.note?.trim() || undefined,
  };
}

/** Enregistre (ou met à jour) un brouillon de lot : aucun mouvement, aucune pièce. */
export async function saveBatchDraft(store: LocalStore, draft: BatchDraft, id?: string): Promise<string> {
  if (id) {
    const cur = store.get('productionBatches', id);
    if (cur?.status === 'done') throw new Error('Ce lot est déjà validé.');
    await store.update('productionBatches', id, batchRecord(draft));
    return id;
  }
  const rec = await store.insert('productionBatches', {
    ...batchRecord(draft),
    number: nextDocNumber(store, 'LOT'),
    at: new Date().toISOString(),
    status: 'draft',
    pieceIds: [],
    movementIds: [],
  });
  return rec.id;
}

/**
 * Valide un lot, en un seul lot d'écritures (tout ou rien) :
 * - un mouvement `consumption` atelier → hors stock par matière utilisée ;
 * - les pièces (références uniques, ou une fiche de série par déclinaison) et un mouvement `production` hors stock → atelier chacune ;
 * - le lot, au statut « validé », avec son coût de revient par pièce.
 * Les prix des déclinaisons en mode « calculé » sont mis à jour quand le prix calculé est retenu.
 */
export async function validateBatch(
  store: LocalStore,
  draft: BatchDraft,
  ctx: { id?: string; pricing: PricingSettings; prices: PriceSource },
): Promise<{ batchId: string; pieceIds: string[] }> {
  const variants = new Map(store.all('variants').map((v) => [v.id, v]));
  const materials = new Map(store.all('materials').map((m) => [m.id, m]));
  const model = store.get('models', draft.modelId);
  if (!model) throw new Error('Modèle introuvable.');
  const summary = batchSummary(draft, variants, materials, ctx.pricing);
  const errors = draftErrors(draft, summary.units);
  if (errors.length || !summary.cost) throw new Error(errors.join(' ') || 'Lot vide.');
  const existing = ctx.id ? store.get('productionBatches', ctx.id) : undefined;
  if (existing?.status === 'done') throw new Error('Ce lot est déjà validé.');

  const at = new Date().toISOString();
  const pieceIds: string[] = [];
  let batchId = existing?.id ?? '';
  const metalMaterial = draft.materials.map((m) => materials.get(m.materialId)).find((m) => m?.unit === 'mg' && m.metal);

  await store.batch((b) => {
    ensureBaseLocations(b, store);
    batchId ||= b.newId();
    const movements: NewMovement[] = [];

    for (const m of draft.materials) {
      if (m.qty <= 0) continue;
      const mat = materials.get(m.materialId);
      movements.push({
        nature: 'consumption',
        materialId: m.materialId,
        qty: m.qty,
        weightMg: mat?.unit === 'mg' ? m.qty : undefined,
        ...movementMetal(mat?.metal, mat?.fineness),
        fromLocationId: WORKSHOP,
        toLocationId: OUTSIDE,
        totalPriceCents: Math.round(mat?.unit === 'mg' ? (m.qty * m.costPerUnitCents) / 1000 : m.qty * m.costPerUnitCents),
        docType: 'production',
        docId: batchId,
      });
    }

    const prefix = refPrefixFor(model);
    const lines = draft.lines.filter((l) => l.qty > 0);
    const refs = pieceRefs(store, prefix, draft.series ? lines.length : summary.units, new Date(at));
    let r = 0;
    for (const row of summary.perVariant) {
      const v = variants.get(row.variantId);
      const choice = chosenPrice(draft, row, v);
      const price = choice === 'computed' ? row.computed : row.current;
      if (v && choice === 'computed' && v.priceMode === 'computed') {
        b.update('variants', v.id, { priceProCents: row.computed.proCents, pricePublicCents: row.computed.publicCents });
      }
      const metal = v?.metal ?? metalMaterial?.metal;
      const fineness = v?.metal ? v.fineness : metalMaterial?.fineness;
      const count = draft.series ? 1 : row.qty;
      for (let k = 0; k < count; k++) {
        const pieceId = b.newId();
        const qty = draft.series ? row.qty : 1;
        b.insert('pieces', {
          id: pieceId,
          ref: refs[r++]!,
          variantId: row.variantId,
          modelId: model.id,
          label: variantTitle(model, v),
          batchId,
          metal,
          fineness,
          pricePublicCents: price.publicCents,
          priceProCents: price.proCents,
          costCents: summary.cost!.perUnitCents,
          hallmarked: false,
          photoBlobIds: [],
          ...(draft.series ? { seriesQty: row.qty } : {}),
        });
        pieceIds.push(pieceId);
        movements.push({
          nature: 'production',
          pieceId,
          qty,
          weightMg: v?.refWeightMg !== undefined ? v.refWeightMg * qty : undefined,
          ...movementMetal(metal, fineness),
          fromLocationId: OUTSIDE,
          toLocationId: WORKSHOP,
          docType: 'production',
          docId: batchId,
        });
      }
    }

    const written = writeMovements(b, movements, at);
    const record = {
      ...batchRecord(draft),
      status: 'done' as const,
      costPerUnitCents: summary.cost!.perUnitCents,
      pieceIds,
      movementIds: written.map((m) => m.id),
    };
    if (existing) b.update('productionBatches', existing.id, { ...record, at });
    else b.insert('productionBatches', { ...record, id: batchId, number: nextDocNumber(store, 'LOT'), at });
  });
  return { batchId, pieceIds };
}

/**
 * Pièces d'un lot qui ont quitté l'atelier (ou dont une partie de la série est sortie) :
 * un lot ne s'annule que si toutes ses pièces sont encore à l'atelier, au complet.
 */
export function batchPiecesMoved(batch: ProductionBatch, movements: readonly Movement[], pieces: ReadonlyMap<string, { seriesQty?: number }>): string[] {
  return batch.pieceIds.filter((id) => {
    if (pieceLocation(movements, id) !== WORKSHOP) return true;
    return pieceQty(movements, id) !== (pieces.get(id)?.seriesQty ?? 1);
  });
}

/**
 * Annule un lot validé (erreur de saisie) : contre-mouvement de chaque mouvement du lot (la matière revient,
 * les pièces sortent), fiches de pièces retirées, lot marqué annulé. Refusé si une pièce a déjà bougé.
 */
export async function cancelBatch(store: LocalStore, batchId: string, reason?: string): Promise<void> {
  const batch = store.get('productionBatches', batchId);
  if (!batch || batch.status !== 'done') throw new Error('Seul un lot validé peut être annulé.');
  if (batch.cancelledAt) throw new Error('Ce lot est déjà annulé.');
  const all = journal(store);
  const pieces = new Map(store.all('pieces').map((p) => [p.id, p]));
  if (batchPiecesMoved(batch, all, pieces).length) throw new Error('Des pièces de ce lot ont déjà quitté l’atelier : le lot ne peut plus être annulé.');
  const reversed = new Set(all.filter((m) => m.reverses).map((m) => m.reverses));
  const own = all.filter((m) => m.docType === 'production' && m.docId === batchId && !m.reverses && !reversed.has(m.id));
  const at = new Date().toISOString();
  const note = `Annulation du lot ${batch.number}${reason?.trim() ? ` — ${reason.trim()}` : ''}`;
  await store.batch((b) => {
    const list = own.map((m) => {
      const { id: _i, createdAt: _c, updatedAt: _u, hlc: _h, deviceId: _d, deletedAt: _x, ...mv } = m;
      const rev = reverseMovement(mv as Movement, { id: 'tmp', at, note });
      const { id: _tmp, ...rest } = rev;
      return rest;
    });
    writeMovements(b, list, at);
    for (const id of batch.pieceIds) if (pieces.has(id)) b.update('pieces', id, { deletedAt: at });
    b.update('productionBatches', batchId, { cancelledAt: at, note: [batch.note, note].filter(Boolean).join('\n') });
  });
}
