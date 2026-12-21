/**
 * Données prêtes à afficher, préparées par le cœur pour les thèmes : prix formatés, disponibilité, liens, texte riche
 * découpé. Un thème ne calcule rien ; il reçoit ces vues (docs/17_SITE_BOUTIQUE.md §7).
 */
import {
  excerpt, formatPrice, isPurchasable, priceFrom,
  type SiteCatalog, type SiteCollection, type SiteContent, type SiteImage, type SiteProduct, type SiteSettings, type SiteStatus, type TextBlock,
} from '@orfesync/site-kit';
import { richBlocks, typo } from './text';

export interface NavLink {
  label: string;
  href: string;
}

export interface SiteView {
  slug: string;
  name: string;
  origin: string;
  content: SiteContent;
  status: SiteStatus;
  /** Aperçu privé : bandeau, avertissements « texte type », noindex. */
  preview: boolean;
  /** Le paiement en ligne est ouvert. */
  canSell: boolean;
  nav: NavLink[];
  footerLinks: NavLink[];
  /** Pages légales : livraison et retours, CGV, mentions légales, confidentialité. */
  legalLinks: NavLink[];
  categories: (NavLink & { slug: string })[];
  hasArchives: boolean;
  /** Clé du panier dans le navigateur (une par site). */
  cartKey: string;
  /** Résumé des modes de livraison (« Lettre suivie — 4 € · 2 à 4 jours ouvrés »). */
  shipping: string[];
  /** Pays desservis (codes ISO et noms). */
  countries: { code: string; label: string }[];
}

export interface ProductCard {
  id: string;
  slug: string;
  href: string;
  name: string;
  image?: SiteImage;
  /** Seconde photo, montrée au survol. */
  hoverImage?: SiteImage;
  priceLabel: string;
  /** Prix différents selon la déclinaison : afficher « à partir de ». */
  priceVaries: boolean;
  soldOut: boolean;
  isUnique: boolean;
  /** « Pièce unique », « Série de 12 », « Fabriqué à la commande ». */
  editionLabel?: string;
  isNew: boolean;
  collection?: NavLink & { slug: string };
  categoryLabel?: string;
  summary: string;
}

export interface VariantView {
  id: string;
  label: string;
  size?: string;
  priceCents: number;
  priceLabel: string;
  available: number;
}

export interface ProductDetail extends ProductCard {
  images: SiteImage[];
  description: TextBlock[];
  material?: string;
  weightLabel?: string;
  variants: VariantView[];
  /** Achetable maintenant (au moins une déclinaison disponible, collection non archivée). */
  purchasable: boolean;
  archived: boolean;
  related: ProductCard[];
  /** Toutes les pièces proposées viennent de la même collection (titre « Dans la collection… »). */
  relatedSameCollection: boolean;
}

export interface CollectionView {
  slug: string;
  name: string;
  href: string;
  description: TextBlock[];
  summary: string;
  image?: SiteImage;
  archived: boolean;
  products: ProductCard[];
}

export const COUNTRY_LABELS: Record<string, string> = {
  FR: 'France', BE: 'Belgique', CH: 'Suisse', LU: 'Luxembourg', MC: 'Monaco', DE: 'Allemagne', ES: 'Espagne', IT: 'Italie',
  PT: 'Portugal', NL: 'Pays-Bas', AT: 'Autriche', IE: 'Irlande', GB: 'Royaume-Uni', US: 'États-Unis', CA: 'Canada', DK: 'Danemark', SE: 'Suède',
};

const NEW_DAYS = 45;

export function editionLabel(p: SiteProduct): string | undefined {
  if (p.edition === 'unique') return 'Pièce unique';
  if (p.edition === 'series') return p.editionSize ? `Série de ${p.editionSize}` : 'Petite série';
  if (p.edition === 'made_to_order') return 'Fabriqué à la commande';
  return undefined;
}

export function weightLabel(mg: number | undefined): string | undefined {
  if (!mg) return undefined;
  const g = mg / 1000;
  return `≈ ${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: g < 10 ? 1 : 0 }).format(g)} g`;
}

export function sortProducts(products: SiteProduct[]): SiteProduct[] {
  return [...products].sort((a, b) => (a.sort ?? 1e9) - (b.sort ?? 1e9) || a.name.localeCompare(b.name, 'fr'));
}

export class CatalogView {
  readonly collections: Map<string, SiteCollection>;
  readonly categories: Map<string, string>;

  constructor(readonly catalog: SiteCatalog, readonly avail: Map<string, number>, readonly now = new Date()) {
    this.collections = new Map(catalog.collections.map((c) => [c.slug, c]));
    this.categories = new Map(catalog.categories.map((c) => [c.slug, typo(c.label)]));
  }

  isArchived(p: SiteProduct): boolean {
    return !!(p.collection && this.collections.get(p.collection)?.archived);
  }

  card(p: SiteProduct): ProductCard {
    const price = priceFrom(p);
    const col = p.collection ? this.collections.get(p.collection) : undefined;
    const added = p.addedAt ? Date.parse(p.addedAt) : NaN;
    return {
      id: p.id,
      slug: p.slug,
      href: `/shop/p/${p.slug}`,
      name: typo(p.name),
      ...(p.images[0] ? { image: p.images[0] } : {}),
      ...(p.images[1] ? { hoverImage: p.images[1] } : {}),
      priceLabel: formatPrice(price.cents),
      priceVaries: price.varies,
      soldOut: !isPurchasable(this.catalog, p, this.avail),
      isUnique: p.edition === 'unique',
      ...(editionLabel(p) ? { editionLabel: editionLabel(p) } : {}),
      isNew: Number.isFinite(added) && this.now.getTime() - added < NEW_DAYS * 86_400_000,
      ...(col ? { collection: { slug: col.slug, label: typo(col.name), href: `/collections/${col.slug}` } } : {}),
      ...(p.category && this.categories.get(p.category) ? { categoryLabel: this.categories.get(p.category) } : {}),
      summary: excerpt(p.description, 140),
    };
  }

  /** Produits en vente (hors collections archivées), triés. */
  forSale(filter?: (p: SiteProduct) => boolean): ProductCard[] {
    const cards = sortProducts(this.catalog.products.filter((p) => !this.isArchived(p) && (!filter || filter(p)))).map((p) => this.card(p));
    // Pièces disponibles d'abord, épuisées ensuite (ordre de l'atelier conservé dans chaque groupe).
    return [...cards.filter((c) => !c.soldOut), ...cards.filter((c) => c.soldOut)];
  }

  newest(n: number): ProductCard[] {
    const list = this.catalog.products.filter((p) => !this.isArchived(p));
    return [...list].sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? '') || (a.sort ?? 1e9) - (b.sort ?? 1e9)).slice(0, n).map((p) => this.card(p));
  }

  detail(slug: string): ProductDetail | null {
    const p = this.catalog.products.find((x) => x.slug === slug);
    if (!p) return null;
    const archived = this.isArchived(p);
    // Même collection d'abord, puis même catégorie, puis le reste : toujours 4 pièces, disponibles en tête.
    const pool = sortProducts(this.catalog.products.filter((x) => x.id !== p.id && !this.isArchived(x)));
    const rank = (x: SiteProduct) => (p.collection && x.collection === p.collection ? 0 : p.category && x.category === p.category ? 1 : 2);
    const cards = pool.map((x, i) => ({ x, i, r: rank(x), c: this.card(x) }));
    const related = cards.sort((a, b) => Number(a.c.soldOut) - Number(b.c.soldOut) || a.r - b.r || a.i - b.i).slice(0, 4).sort((a, b) => a.r - b.r || a.i - b.i).map((e) => e.c);
    const relatedSameCollection = !!p.collection && related.every((c) => c.collection?.slug === p.collection);
    return {
      ...this.card(p),
      images: p.images,
      description: richBlocks(p.description),
      ...(p.material ? { material: p.material } : {}),
      ...(weightLabel(p.weightMg) ? { weightLabel: weightLabel(p.weightMg) } : {}),
      variants: p.variants.map((v) => ({
        id: v.id, label: v.label || v.size || 'Modèle unique', ...(v.size ? { size: v.size } : {}),
        priceCents: v.priceCents, priceLabel: formatPrice(v.priceCents), available: archived ? 0 : this.avail.get(v.id) ?? v.available,
      })),
      purchasable: !archived && isPurchasable(this.catalog, p, this.avail),
      archived,
      related,
      relatedSameCollection,
    };
  }

  collection(slug: string): CollectionView | null {
    const c = this.collections.get(slug);
    if (!c) return null;
    const products = sortProducts(this.catalog.products.filter((p) => p.collection === slug)).map((p) => this.card(p));
    return {
      slug: c.slug, name: typo(c.name), href: c.archived ? `/archives#${c.slug}` : `/collections/${c.slug}`,
      description: richBlocks(c.description), summary: excerpt(c.description, 160),
      ...(c.image ?? products[0]?.image ? { image: c.image ?? products[0]?.image } : {}),
      archived: !!c.archived, products,
    };
  }

  collectionsList(archived: boolean): CollectionView[] {
    return this.catalog.collections.filter((c) => !!c.archived === archived).map((c) => this.collection(c.slug)!).filter((c) => archived || c.products.length > 0);
  }
}

export function shippingSummary(settings: SiteSettings): string[] {
  const lines = settings.shipping.methods.map((m) => `${m.label} — ${m.pickup || m.priceCents === 0 ? 'gratuit' : formatPrice(m.priceCents)}${m.delay ? ` · ${m.delay}` : ''}`);
  if (settings.shipping.freeFromCents != null) lines.push(`Livraison offerte dès ${formatPrice(settings.shipping.freeFromCents)} d’achat`);
  return lines;
}

export function buildSiteView(input: { slug: string; origin: string; content: SiteContent; catalog: SiteCatalog; settings: SiteSettings; status: SiteStatus; preview: boolean; canSell: boolean }): SiteView {
  const { catalog } = input;
  const hasArchives = catalog.collections.some((c) => c.archived);
  const usedCategories = new Set(catalog.products.map((p) => p.category).filter(Boolean));
  return {
    slug: input.slug,
    name: input.content.brand.name,
    origin: input.origin,
    content: input.content,
    status: input.status,
    preview: input.preview,
    canSell: input.canSell,
    nav: [
      { label: 'Boutique', href: '/shop' },
      ...(hasArchives ? [{ label: 'Archives', href: '/archives' }] : []),
      { label: input.content.about.title || 'À propos', href: '/a-propos' },
      { label: input.content.contact.title || 'Contact', href: '/contact' },
    ],
    footerLinks: [
      { label: 'Boutique', href: '/shop' },
      { label: 'À propos', href: '/a-propos' },
      { label: 'Contact', href: '/contact' },
    ],
    legalLinks: [
      { label: 'Livraison & retours', href: '/livraison-retours' },
      { label: 'CGV', href: '/cgv' },
      { label: 'Mentions légales', href: '/mentions-legales' },
      { label: 'Confidentialité', href: '/confidentialite' },
    ],
    categories: catalog.categories.filter((c) => usedCategories.has(c.slug)).map((c) => ({ slug: c.slug, label: typo(c.label), href: `/shop/${c.slug}` })),
    hasArchives,
    cartKey: `orfesync-panier:${input.slug}`,
    shipping: shippingSummary(input.settings),
    countries: input.settings.countries.map((code) => ({ code, label: COUNTRY_LABELS[code] ?? code })),
  };
}
