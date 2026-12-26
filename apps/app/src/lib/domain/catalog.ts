import { batchCost, computePrice, isPrecious, priceAlert, priceFor, type CostLine, type PriceSource, type PricingSettings } from '@orfesync/metals';
import type { BomLine, BuiltinCategory, LocalStore, Material, Model, NewRecord, Variant } from '@orfesync/db-local';

/** Catégories fournies. À l'écran, passer par `categoriesOf` / `categoryName` (`./catalog-groups`) : l'atelier peut les renommer, en ajouter, en retirer. */
export const MODEL_CATEGORIES: [BuiltinCategory, string][] = [
  ['collier', 'Collier'],
  ['bracelet', 'Bracelet'],
  ['bague', 'Bague'],
  ['boucles', 'Boucles d’oreilles'],
  ['pendentif', 'Pendentif'],
  ['cheville', 'Chaîne de cheville'],
  ['broche', 'Broche'],
  ['porte_cles', 'Porte-clés'],
  ['autre', 'Autre'],
];

/** Nomenclature effective d'une déclinaison : la sienne si elle en a une, sinon celle du modèle. */
export const effectiveBom = (model: Pick<Model, 'bom'>, variant?: Pick<Variant, 'bom'>): BomLine[] => (variant?.bom?.length ? variant.bom : model.bom) ?? [];
/** Temps de fabrication effectif (minutes par pièce). */
export const effectiveLabor = (model: Pick<Model, 'laborMinutes'>, variant?: Pick<Variant, 'laborMinutes'>): number => variant?.laborMinutes ?? model.laborMinutes ?? 0;

/**
 * Coût unitaire d'une matière, en centimes : par gramme pour un métal (unité mg), par unité sinon.
 * Métal précieux : valeur au cours du jour (poids fin × cours) quand le cours est connu — coût de remplacement —,
 * sinon le coût par défaut de la matière (prix d'achat). 0 si rien n'est connu.
 */
export function materialUnitCostCents(material: Pick<Material, 'unit' | 'metal' | 'fineness' | 'defaultUnitCostCents'> | undefined, prices: PriceSource): number {
  if (!material) return 0;
  if (material.unit === 'mg' && isPrecious(material.metal) && material.fineness) {
    const p = priceFor(prices, material.metal);
    if (p !== undefined) return Math.round((p * material.fineness) / 1000);
  }
  return material.defaultUnitCostCents ?? 0;
}

/** Ligne de coût (`@orfesync/metals`) pour une quantité de matière (mg pour un métal, unités sinon). */
export function costLine(material: Pick<Material, 'unit'> | undefined, qty: number, unitCostCents: number): CostLine {
  return material?.unit === 'mg' ? { kind: 'metal', weightMg: qty, costPerGramCents: unitCostCents } : { kind: 'unit', qty, unitCostCents };
}

export interface VariantPricing {
  costCents: number;
  materialCents: number;
  laborCents: number;
  proCents: number;
  publicCents: number;
  /** Prix public actuel inférieur au prix calculé (au-delà de la tolérance). */
  alert: null | { gapCents: number; gapPct: number };
  /** Une matière de la nomenclature n'a ni cours ni coût connu. */
  missingCosts: boolean;
}

/** Prix calculé d'une déclinaison à partir de sa nomenclature et de son temps (une pièce). */
export function variantPricing(
  model: Pick<Model, 'bom' | 'laborMinutes'>,
  variant: Pick<Variant, 'bom' | 'laborMinutes' | 'pricePublicCents'> | undefined,
  materials: ReadonlyMap<string, Material>,
  prices: PriceSource,
  pricing: PricingSettings,
): VariantPricing {
  let missingCosts = false;
  const lines = effectiveBom(model, variant).map((l) => {
    const m = materials.get(l.materialId);
    const unit = materialUnitCostCents(m, prices);
    if (!unit) missingCosts = true;
    return costLine(m, l.qty, unit);
  });
  const cost = batchCost({ lines, laborMinutes: effectiveLabor(model, variant), hourlyRateCents: pricing.hourlyRateCents, units: 1 });
  const { proCents, publicCents } = computePrice(cost.totalCents, pricing);
  return {
    costCents: cost.totalCents,
    materialCents: cost.materialCents + cost.supplyCents,
    laborCents: cost.laborCents,
    proCents,
    publicCents,
    alert: variant && variant.pricePublicCents > 0 ? priceAlert(variant.pricePublicCents, publicCents) : null,
    missingCosts,
  };
}

/** Libellé d'une déclinaison : « Triple lien — T54 · argent poli ». */
export const variantTitle = (model: Pick<Model, 'name'> | undefined, variant: Pick<Variant, 'label'> | undefined) =>
  [model?.name, variant?.label].filter(Boolean).join(' — ');

// ---------------------------------------------------------------- actions

export type ModelInput = Pick<Model, 'name' | 'category'> & Partial<Pick<Model, 'collection' | 'description' | 'photoBlobIds' | 'published' | 'bom' | 'laborMinutes' | 'refPrefix'>> & {
  /** Prix public connu dès la création (téléphone) : la déclinaison « Unique » passe en prix fixé à la main. */
  pricePublicCents?: number;
};

/** Crée un modèle avec une première déclinaison « Unique » (une pièce unique = un modèle à une déclinaison). */
export async function createModel(store: LocalStore, input: ModelInput): Promise<string> {
  let modelId = '';
  await store.batch((b) => {
    const m = b.insert('models', {
      name: input.name.trim(),
      category: input.category,
      collection: input.collection?.trim() || undefined,
      description: input.description,
      photoBlobIds: input.photoBlobIds ?? [],
      published: input.published ?? false,
      bom: input.bom ?? [],
      laborMinutes: input.laborMinutes ?? 0,
      refPrefix: input.refPrefix?.trim().toUpperCase() || undefined,
    });
    modelId = m.id;
    const price = input.pricePublicCents && input.pricePublicCents > 0 ? input.pricePublicCents : 0;
    b.insert('variants', { modelId: m.id, label: 'Unique', pricePublicCents: price, priceProCents: 0, priceMode: price ? 'manual' : 'computed' });
  });
  return modelId;
}

export async function updateModel(store: LocalStore, id: string, patch: Partial<Omit<Model, 'id'>>) {
  return store.update('models', id, patch);
}

export type VariantInput = Omit<NewRecord<Variant>, 'modelId'>;

export async function addVariant(store: LocalStore, modelId: string, input: Partial<VariantInput> & { label: string }) {
  return store.insert('variants', {
    pricePublicCents: 0,
    priceProCents: 0,
    priceMode: 'computed',
    ...input,
    modelId,
  });
}

export async function updateVariant(store: LocalStore, id: string, patch: Partial<Omit<Variant, 'id' | 'modelId'>>) {
  return store.update('variants', id, patch);
}

/** Duplique une déclinaison (nouvelle taille, autre finition). */
export async function duplicateVariant(store: LocalStore, id: string) {
  const v = store.get('variants', id);
  if (!v) throw new Error('Déclinaison introuvable');
  const { id: _id, createdAt: _c, updatedAt: _u, hlc: _h, deviceId: _d, deletedAt: _x, ...rest } = v;
  return store.insert('variants', { ...rest, label: `${v.label} (copie)`, sku: undefined });
}

/** Applique le prix calculé (pro et public) à une déclinaison. */
export async function applyComputedPrice(store: LocalStore, variantId: string, p: { proCents: number; publicCents: number }) {
  return store.update('variants', variantId, { priceProCents: p.proCents, pricePublicCents: p.publicCents });
}

/** Archive un modèle (et le masque des listes) ; ses pièces restent. */
export async function archiveModel(store: LocalStore, id: string, archived = true) {
  return store.update('models', id, { archived });
}
