/**
 * Catalogue publié sur le site OrfèSync (docs/17_SITE_BOUTIQUE.md §5) : modèles « En ligne », déclinaisons avec prix
 * public et quantité disponible à l'atelier au moment de la publication. Liste blanche : jamais de prix pro, de coût,
 * de référence de pièce ni de cliente.
 */
import { metalLabel } from '@orfesync/consignment';
import type { LocalStore, Model, Variant } from '@orfesync/db-local';
import { slugify, type Edition, type SiteCatalog, type SiteProduct, type SiteVariant } from '@orfesync/site-kit';
import { availableByVariant } from './eshop';
import { categoriesOf, collectionKey, collectionsOf } from './catalog-groups';

const live = <T extends { deletedAt?: string }>(rows: T[]) => rows.filter((r) => !r.deletedAt);
const SLUG_OK = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** Modèles publiés : « En ligne » et non archivés. */
export function siteModels(store: LocalStore): Model[] {
  return live(store.all('models')).filter((m) => m.online && !m.archived);
}

/** Adresse d'un produit : handle de la boutique précédente (mêmes adresses `/shop/p/…`), sinon le nom. */
function productSlug(model: Model, variants: Variant[]): string {
  const handle = variants.map((v) => v.eshop?.handle?.trim()).find(Boolean);
  const fromHandle = handle ? (SLUG_OK.test(handle) ? handle : slugify(handle, 120)) : '';
  return fromHandle || slugify(model.name, 120) || `modele-${model.id.slice(0, 8).toLowerCase()}`;
}

/**
 * Construit le catalogue à publier. `photoUrls` : modèle → adresses publiques de ses photos, dans l'ordre
 * (copiées au préalable sur le stockage public) ; la photo d'une collection y est sous l'id de sa ligne `catalogGroups`.
 * Catégorie ou collection désactivée : absente du site, ses modèles restent en vente. Collection passée : archives. Fonction pure : aucune écriture, aucun réseau.
 */
export function buildSiteCatalog(store: LocalStore, photoUrls: ReadonlyMap<string, string[]>, now = new Date()): SiteCatalog {
  const models = siteModels(store).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name, 'fr'));
  const stock = availableByVariant(store);
  const variantsOf = new Map<string, Variant[]>();
  for (const v of live(store.all('variants'))) if (!v.archived) (variantsOf.get(v.modelId) ?? variantsOf.set(v.modelId, []).get(v.modelId)!).push(v);
  const piecesOf = new Map<string, { seriesQty?: number }[]>();
  for (const p of live(store.all('pieces'))) if (p.modelId) (piecesOf.get(p.modelId) ?? piecesOf.set(p.modelId, []).get(p.modelId)!).push(p);

  const groups = store.all('catalogGroups');
  const categories = categoriesOf(groups, models).filter((c) => !c.hidden);
  const collections = collectionsOf(groups, models).filter((c) => !c.hidden);
  const categorySlug = new Map(categories.map((c) => [c.key, c.slug]));
  const collectionSlugs = new Map(collections.map((c) => [c.key, c.slug]));
  const usedSlugs = new Set<string>();
  const products: SiteProduct[] = [];

  for (const m of models) {
    const variants = (variantsOf.get(m.id) ?? [])
      .filter((v) => v.pricePublicCents > 0)
      .sort((a, b) => a.label.localeCompare(b.label, 'fr', { numeric: true }));
    if (!variants.length) continue;
    let slug = productSlug(m, variants);
    for (let i = 2; usedSlugs.has(slug); i++) slug = `${productSlug(m, variants).slice(0, 115)}-${i}`;
    usedSlugs.add(slug);

    const category = categorySlug.get(m.category);
    const collectionSlug = collectionSlugs.get(collectionKey(m.collection));

    const materials = [...new Set(variants.map((v) => metalLabel(v.metal, v.fineness)).filter(Boolean))];
    const weights = variants.map((v) => v.refWeightMg).filter((w): w is number => typeof w === 'number' && w > 0);
    const pieces = piecesOf.get(m.id) ?? [];
    const seriesTotal = pieces.reduce((n, p) => n + (p.seriesQty ?? 0), 0);
    const edition: Edition | undefined = seriesTotal > 0 ? 'series' : pieces.length === 1 ? 'unique' : undefined;

    const siteVariants: SiteVariant[] = variants.map((v) => ({
      id: v.id,
      label: v.label,
      ...(v.size ? { size: v.size } : {}),
      priceCents: v.pricePublicCents,
      available: Math.max(0, stock.get(v.id) ?? 0),
    }));
    products.push({
      id: m.id,
      slug,
      name: m.name,
      ...(category ? { category } : {}),
      ...(collectionSlug ? { collection: collectionSlug } : {}),
      ...(m.description?.trim() ? { description: m.description.trim() } : {}),
      images: (photoUrls.get(m.id) ?? []).map((url) => ({ url, alt: m.name })),
      ...(materials.length ? { material: materials.join(' / ') } : {}),
      ...(weights.length ? { weightMg: Math.min(...weights) } : {}),
      ...(edition ? { edition } : {}),
      ...(edition === 'series' ? { editionSize: seriesTotal } : {}),
      sort: products.length,
      addedAt: m.createdAt,
      variants: siteVariants,
    });
  }

  const usedCategories = new Set(products.map((p) => p.category));
  const usedCollections = new Set(products.map((p) => p.collection));
  return {
    version: 1,
    publishedAt: now.toISOString(),
    source: 'app',
    categories: categories.filter((c) => usedCategories.has(c.slug)).map((c) => ({ slug: c.slug, label: c.plural })),
    collections: collections.filter((c) => usedCollections.has(c.slug)).map((c) => {
      const url = c.rec ? photoUrls.get(c.rec.id)?.[0] : undefined;
      return {
        slug: c.slug, name: c.name,
        ...(c.description ? { description: c.description } : {}),
        ...(url ? { image: { url, alt: c.name } } : {}),
        ...(c.past ? { archived: true } : {}),
      };
    }),
    products,
  };
}
