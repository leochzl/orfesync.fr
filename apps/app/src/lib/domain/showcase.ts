import { finenessLabel, type Metal } from '@orfesync/metals';
import type { ShowcasePayload } from '@orfesync/db-server/showcase';
import type { LocalStore, Model, Variant, Workshop } from '@orfesync/db-local';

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

const CATEGORY_LABEL: Record<Model['category'], string> = {
  collier: 'Collier', bracelet: 'Bracelet', bague: 'Bague', boucles: 'Boucles d’oreilles', cheville: 'Chaîne de cheville',
  pendentif: 'Pendentif', broche: 'Broche', porte_cles: 'Porte-clés', autre: 'Autre',
};

/**
 * Contenu de la vitrine publique (docs/8_SITE_SCENE_3D.md §7) : seulement ce que l'atelier a choisi.
 * Jamais de prix pro ou de revient, de stock, de client, d'adresse (la ville seule).
 */
export function buildShowcasePayload(
  w: Pick<Workshop, 'nomCommercial' | 'raisonSociale' | 'address'>,
  data: { models: Model[]; variants: Variant[]; outlets: ShowcasePayload['outlets'] },
  o: ShowcaseOptions,
  now = new Date(),
): ShowcasePayload {
  const chosen = new Set(o.modelIds);
  const byCollection = new Map<string, ShowcasePayload['collections'][number]['models']>();
  for (const m of data.models) {
    if (!chosen.has(m.id) || m.deletedAt || m.archived) continue;
    const vs = data.variants.filter((v) => v.modelId === m.id && !v.deletedAt);
    const prices = vs.map((v) => v.pricePublicCents).filter((c) => c > 0);
    const metals = [...new Set(vs.filter((v) => v.metal).map((v) => finenessLabel(v.metal as Metal, v.fineness)))];
    const photoId = m.photoBlobIds[0];
    const key = m.collection?.trim() || 'Créations';
    const list = byCollection.get(key) ?? [];
    list.push({
      id: m.id,
      name: m.name,
      category: CATEGORY_LABEL[m.category] ?? 'Autre',
      ...(m.description ? { description: m.description.slice(0, 600) } : {}),
      ...(photoId && o.photos?.[photoId] ? { photo: o.photos[photoId] } : {}),
      ...(o.showPrices && prices.length ? { priceFromCents: Math.min(...prices) } : {}),
      ...(metals.length ? { materials: metals.join(', ') } : {}),
    });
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
