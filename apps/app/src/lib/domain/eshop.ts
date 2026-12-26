/**
 * Boutique en ligne (docs/11_ESHOP.md) : produits mis en ligne, état de chacun par rapport au dernier fichier envoyé,
 * ventes en ligne. Les échanges avec la boutique passent par des fichiers (aucun accès à son API).
 */
import type { EshopExportRow } from '@orfesync/import';
import { WORKSHOP_ID, type EshopPlatform, type LocalStore, type Model, type PosSale, type Variant } from '@orfesync/db-local';
import { categoryName } from './catalog-groups';
import { pieceStates } from './pieces';

const live = <T extends { deletedAt?: string }>(rows: T[]) => rows.filter((r) => !r.deletedAt);

/** Pièces disponibles à la vente en ligne, par déclinaison : à l'atelier, non réservées (séries : exemplaires restants). */
export function availableByVariant(store: LocalStore): Map<string, number> {
  const pieces = live(store.all('pieces')).filter((p) => p.variantId && !p.reservedAt && !p.reservedFor);
  const states = pieceStates(store.all('movements'), pieces, store.all('locations'));
  const out = new Map<string, number>();
  for (const p of pieces) {
    const st = states.get(p.id);
    if (st?.status !== 'workshop' || !st.qty) continue;
    out.set(p.variantId!, (out.get(p.variantId!) ?? 0) + st.qty);
  }
  return out;
}

/** Lignes du fichier produits : déclinaisons actives des modèles mis en ligne (tous les modèles si `all`). */
export function eshopExportRows(store: LocalStore, opts: { all?: boolean } = {}): EshopExportRow[] {
  const models = new Map(live(store.all('models')).filter((m) => !m.archived && (opts.all || m.online)).map((m) => [m.id, m]));
  const stock = availableByVariant(store);
  return live(store.all('variants'))
    .filter((v) => !v.archived && models.has(v.modelId))
    .sort((a, b) => models.get(a.modelId)!.name.localeCompare(models.get(b.modelId)!.name, 'fr') || a.label.localeCompare(b.label, 'fr', { numeric: true }))
    .map((v) => {
      const m = models.get(v.modelId)!;
      return {
        model: { id: m.id, name: m.name, description: m.description, collection: m.collection, categoryLabel: categoryName(store.all('catalogGroups'), m.category) },
        variant: { id: v.id, label: v.label, size: v.size, sku: v.sku, pricePublicCents: v.pricePublicCents, eshop: v.eshop },
        stock: stock.get(v.id) ?? 0,
      };
    });
}

export type EshopState = 'offline' | 'new' | 'changed' | 'synced';
export const ESHOP_STATE_LABEL: Record<EshopState, string> = {
  offline: 'Hors ligne',
  new: 'À ajouter',
  changed: 'À mettre à jour',
  synced: 'À jour',
};

export interface EshopModelRow {
  model: Model;
  variants: Variant[];
  stock: number;
  minPrice: number;
  maxPrice: number;
  state: EshopState;
  /** Déjà présent sur la boutique (identifiants repris d'un import) ou déjà envoyé dans un fichier. */
  known: boolean;
}

/** Un modèle par ligne, avec son état par rapport au dernier fichier envoyé. */
export function eshopModels(store: LocalStore): EshopModelRow[] {
  const w = store.get('workshop', WORKSHOP_ID);
  const sent = w?.eshop?.sent ?? {};
  const stock = availableByVariant(store);
  const byModel = new Map<string, Variant[]>();
  for (const v of live(store.all('variants'))) if (!v.archived) (byModel.get(v.modelId) ?? byModel.set(v.modelId, []).get(v.modelId)!).push(v);
  return live(store.all('models'))
    .filter((m) => !m.archived)
    .map((model) => {
      const variants = byModel.get(model.id) ?? [];
      const prices = variants.map((v) => v.pricePublicCents);
      const known = variants.some((v) => v.eshop || sent[v.id]);
      const changed = variants.some((v) => { const s = sent[v.id]; return !s || s.stock !== (stock.get(v.id) ?? 0) || s.priceCents !== v.pricePublicCents; });
      const state: EshopState = !model.online ? 'offline' : !known ? 'new' : changed ? 'changed' : 'synced';
      return {
        model, variants, known, state,
        stock: variants.reduce((n, v) => n + (stock.get(v.id) ?? 0), 0),
        minPrice: prices.length ? Math.min(...prices) : 0,
        maxPrice: prices.length ? Math.max(...prices) : 0,
      };
    })
    .sort((a, b) => a.model.name.localeCompare(b.model.name, 'fr'));
}

/** Met en ligne / retire des modèles (inclus ou non dans le fichier produits). */
export async function setOnline(store: LocalStore, modelIds: string[], online: boolean) {
  await store.batch((b) => {
    for (const id of modelIds) if (!!store.get('models', id)?.online !== online) b.update('models', id, { online });
  });
}

/** Mémorise ce qui vient d'être envoyé (prix, stock) : sert à repérer ce qui a changé depuis. */
export async function markSent(store: LocalStore, rows: EshopExportRow[]) {
  const w = store.get('workshop', WORKSHOP_ID);
  if (!w || store.isReadOnly()) return;
  const sent = { ...(w.eshop?.sent ?? {}) };
  for (const r of rows) if (r.variant.id) sent[r.variant.id] = { stock: Math.max(0, r.stock), priceCents: r.variant.pricePublicCents };
  await store.update('workshop', WORKSHOP_ID, { eshop: { ...w.eshop, sent, productsExportedAt: new Date().toISOString() } });
}

export async function saveEshop(store: LocalStore, patch: { platform?: EshopPlatform; url?: string; enabled?: boolean }) {
  const w = store.get('workshop', WORKSHOP_ID);
  if (!w) return;
  await store.update('workshop', WORKSHOP_ID, { eshop: { ...w.eshop, ...patch } });
}

/** Ventes en ligne (tickets importés), plus récentes d'abord. */
export const eshopSales = (sales: PosSale[]) => live(sales).filter((s) => s.channel === 'eshop').sort((a, b) => b.at.localeCompare(a.at));
