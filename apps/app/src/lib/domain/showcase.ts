import { finenessLabel, type Metal } from '@orfesync/metals';
import type { ShowcasePayload } from '@orfesync/db-server/showcase';
import type { CatalogGroup, LocalStore, Model, Variant, Workshop } from '@orfesync/db-local';
import { categoryName } from './catalog-groups';

export interface ShowcaseOptions {
  modelIds: string[];
  showPrices: boolean;
  customRequests: boolean;
  tagline?: string;
  about?: string;
  links?: ShowcasePayload['links'];
  /** Photos déjà réduites (data URL) par id de blob ; absente = pas de photo publiée. */
  photos?: Record<string, string>;
}

type ShowcaseModel = ShowcasePayload['collections'][number]['models'][number];
const collectionOf = (m: Pick<Model, 'collection'>) => m.collection?.trim() || 'Créations';

/** Fiche publique d'un modèle : seulement les champs publiés (jamais prix pro, revient ni stock). */
function modelEntry(m: Model, variants: Variant[], showPrices: boolean, photo: string | undefined, groups: readonly CatalogGroup[]): ShowcaseModel {
  const vs = variants.filter((v) => v.modelId === m.id && !v.deletedAt);
  const prices = vs.map((v) => v.pricePublicCents).filter((c) => c > 0);
  const metals = [...new Set(vs.filter((v) => v.metal).map((v) => finenessLabel(v.metal as Metal, v.fineness)))];
  return {
    id: m.id,
    name: m.name,
    category: categoryName(groups, m.category),
    ...(m.description ? { description: m.description.slice(0, 600) } : {}),
    ...(photo ? { photo } : {}),
    ...(showPrices && prices.length ? { priceFromCents: Math.min(...prices) } : {}),
    ...(metals.length ? { materials: metals.join(', ') } : {}),
  };
}

/** FNV-1a 32 bits, en hexadécimal : empreinte courte, stable d'un appareil à l'autre. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Empreinte d'un modèle tel qu'il paraît sur la vitrine : nom, catégorie, collection, description, photo (son id),
 * prix « à partir de » (si les prix sont affichés), matières ; « absent » s'il est supprimé ou archivé.
 * Une synchro qui réécrit le modèle sans rien changer de visible garde la même empreinte.
 */
export function showcaseModelPrint(m: Model | undefined, variants: Variant[], showPrices: boolean, groups: readonly CatalogGroup[] = []): string {
  if (!m || m.deletedAt || m.archived) return 'absent';
  const photoId = m.photoBlobIds[0];
  return hash(JSON.stringify([collectionOf(m), modelEntry(m, variants, showPrices, photoId, groups)]));
}

/** Empreintes des modèles choisis, à enregistrer au moment de publier. */
export function showcaseModelPrints(models: Model[], variants: Variant[], o: Pick<ShowcaseOptions, 'modelIds' | 'showPrices'>, groups: readonly CatalogGroup[] = []): Record<string, string> {
  const byId = new Map(models.map((m) => [m.id, m]));
  return Object.fromEntries(o.modelIds.map((id) => [id, showcaseModelPrint(byId.get(id), variants, o.showPrices, groups)]));
}

/**
 * Nombre de modèles publiés dont le contenu visible a changé depuis la publication. Sans empreintes enregistrées
 * (vitrine publiée avant leur ajout), repli sur la date de mise à jour, jusqu'à la prochaine publication.
 */
export function changedShowcaseModels(
  models: Model[],
  variants: Variant[],
  s: Pick<NonNullable<Workshop['showcase']>, 'modelIds' | 'showPrices' | 'publishedAt' | 'modelPrints'>,
  groups: readonly CatalogGroup[] = [],
): number {
  if (!s.publishedAt) return 0;
  const byId = new Map(models.map((m) => [m.id, m]));
  if (!s.modelPrints) return models.filter((m) => s.modelIds.includes(m.id) && m.updatedAt > s.publishedAt!).length;
  return s.modelIds.filter((id) => s.modelPrints![id] !== showcaseModelPrint(byId.get(id), variants, s.showPrices, groups)).length;
}

/**
 * Contenu de la vitrine publique (docs/8_SITE_SCENE_3D.md §7) : seulement ce que l'atelier a choisi.
 * Jamais de prix pro ou de revient, de stock, de client, d'adresse (la ville seule).
 */
export function buildShowcasePayload(
  w: Pick<Workshop, 'nomCommercial' | 'raisonSociale' | 'address'>,
  data: { models: Model[]; variants: Variant[]; groups?: CatalogGroup[]; outlets: ShowcasePayload['outlets'] },
  o: ShowcaseOptions,
  now = new Date(),
): ShowcasePayload {
  const chosen = new Set(o.modelIds);
  const byCollection = new Map<string, ShowcasePayload['collections'][number]['models']>();
  for (const m of data.models) {
    if (!chosen.has(m.id) || m.deletedAt || m.archived) continue;
    const photoId = m.photoBlobIds[0];
    const key = collectionOf(m);
    const list = byCollection.get(key) ?? [];
    list.push(modelEntry(m, data.variants, o.showPrices, photoId && o.photos?.[photoId] ? o.photos[photoId] : undefined, data.groups ?? []));
    byCollection.set(key, list);
  }
  return {
    version: 1,
    name: (w.nomCommercial || w.raisonSociale || 'Atelier').slice(0, 80),
    ...(o.tagline ? { tagline: o.tagline.slice(0, 140) } : {}),
    ...(o.about ? { about: o.about.slice(0, 2000) } : {}),
    ...(w.address?.city ? { city: w.address.city } : {}),
    ...(o.links && Object.values(o.links).some(Boolean) ? { links: o.links } : {}),
    showPrices: o.showPrices,
    customRequests: o.customRequests,
    collections: [...byCollection].map(([name, models]) => ({ name, models })),
    outlets: data.outlets,
    updatedAt: now.toISOString(),
  };
}

/** Points de vente actifs : dépôts en cours (boutiques) et salons à venir. */
export function activeOutlets(store: LocalStore, today: string): ShowcasePayload['outlets'] {
  const clients = new Map(store.all('clients').map((c) => [c.id, c]));
  const shops = new Map<string, ShowcasePayload['outlets'][number]>();
  for (const c of store.all('consignments')) {
    if (c.deletedAt || c.status !== 'active') continue;
    const shop = clients.get(c.shopId);
    if (shop && !shops.has(shop.id)) shops.set(shop.id, { kind: 'shop', name: shop.name, ...(shop.address?.city ? { city: shop.address.city } : {}) });
  }
  const fairs = store
    .all('fairs')
    .filter((f) => !f.deletedAt && f.status !== 'closed' && f.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((f) => ({ kind: 'fair' as const, name: f.name, ...(f.place ? { city: f.place } : {}), from: f.startDate, to: f.endDate }));
  return [...shops.values(), ...fairs];
}
