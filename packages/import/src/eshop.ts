/**
 * Boutiques en ligne (docs/11_ESHOP.md) : reconnaissance des exports Squarespace, Shopify, WooCommerce et Etsy,
 * lecture du catalogue public (JSON) et fichiers d'export au format de chaque plateforme.
 * Rien ici ne fait d'appel réseau : la lecture du catalogue public passe par le serveur de l'app.
 */
import { norm } from './normalize';
import type { RawTable } from './read';
import type { EshopPlatform } from './types';
import { matchOption } from './match';
import { METALS } from './entities';

const has = (headers: string[], ...names: string[]) => names.every((n) => headers.some((h) => norm(h) === norm(n)));

/** Plateforme d'un fichier exporté, d'après ses en-têtes. */
export function detectEshop(headers: string[]): EshopPlatform | undefined {
  // WooCommerce : exportateur de produits (en-têtes anglais ou traduits), statistiques des commandes
  if (isWooProducts(headers) || isWooOrders(headers)) return 'woocommerce';
  if (has(headers, 'Product ID [Non Editable]') || has(headers, 'Product Page', 'Option Value 1')) return 'squarespace';
  // Commandes Squarespace : « Order ID » + colonnes « Lineitem … » (Shopify : « Name » + « Id »)
  if (has(headers, 'Order ID', 'Lineitem name') || has(headers, 'Channel Order Number')) return 'squarespace';
  if (has(headers, 'TITLE', 'CURRENCY_CODE') || has(headers, 'Sale Date', 'Item Name') || has(headers, 'Sale Date', 'Buyer')) return 'etsy';
  if (has(headers, 'Handle') || has(headers, 'URL handle') || has(headers, 'Lineitem name')) return 'shopify';
  return undefined;
}

/**
 * En-têtes d'export sans équivalent OrfèSync : poids d'expédition (kg), visibilité, promotions…
 * Les images (`Hosted Image URLs`, `Image Src`, `Images`, `IMAGE1`) deviennent les photos du modèle.
 */
export const ESHOP_IGNORED = /^(currency code|materials|image([2-9]|\d{2,})|variation \d (type|name|values)|product type( non editable)?|visible|on sale|sale price|compare at price|weight|length|width|height|product page|option(1|2|3)? name( \d)?|option name \d|image (?!src$).*|variant image.*|seo .*|google shopping .*|gift card|charge tax|tax code|requires shipping|fulfillment service|inventory tracker|continue selling when out of stock|weight unit for display|weight value grams|variant grams|status|published.*|vendor|cost per item)$/;

const money = (cents: unknown) => (typeof cents === 'number' ? (cents / 100).toFixed(2) : String(cents ?? ''));

// ------------------------------------------------------------------ catalogue public (JSON)
interface SqVariant { id?: string; sku?: string; price?: number; priceMoney?: { value?: string }; qtyInStock?: number; unlimited?: boolean; attributes?: Record<string, string> }
interface SqItem { id?: string; title?: string; urlId?: string; assetUrl?: string; items?: { assetUrl?: string }[]; body?: string; excerpt?: string; categories?: string[]; tags?: string[]; structuredContent?: { variants?: SqVariant[] }; variants?: SqVariant[] }

/** Page boutique Squarespace lue au format JSON (`/shop?format=json`) → tableau au format de l'export produits. */
export function fromSquarespaceJson(pages: { items?: SqItem[] }[], name = 'Boutique Squarespace'): RawTable {
  const headers = ['Product ID [Non Editable]', 'Variant ID [Non Editable]', 'Product URL', 'Title', 'Description', 'SKU', 'Option Value 1', 'Option Value 2', 'Price', 'Stock', 'Categories', 'Tags', 'Hosted Image URLs'];
  const rows: RawTable['rows'] = [];
  for (const page of pages) {
    for (const it of page.items ?? []) {
      const variants = it.structuredContent?.variants ?? it.variants ?? [];
      // Image principale puis galerie du produit (séparées par des espaces, comme l'export Squarespace)
      const image = [...new Set([it.assetUrl, ...(it.items ?? []).map((x) => x.assetUrl)].filter((u): u is string => !!u))].join(' ');
      for (const v of variants.length ? variants : [{} as SqVariant]) {
        const opts = Object.values(v.attributes ?? {});
        rows.push([
          it.id ?? '', v.id ?? '', it.urlId ?? '', it.title?.trim() ?? '', it.body ?? it.excerpt ?? '', v.sku ?? '', opts[0] ?? '', opts[1] ?? '',
          v.priceMoney?.value ?? money(v.price), v.unlimited ? 'Unlimited' : v.qtyInStock ?? '', (it.categories ?? []).join(', '), (it.tags ?? []).join(', '), image,
        ]);
      }
    }
  }
  return { name, headers, rows, source: 'paste', platform: 'squarespace' };
}

interface ShVariant { id?: number | string; sku?: string; price?: string; option1?: string | null; option2?: string | null; title?: string; inventory_quantity?: number }
interface ShProduct { id?: number | string; title?: string; handle?: string; body_html?: string; product_type?: string; tags?: string | string[]; variants?: ShVariant[]; image?: { src?: string } | null; images?: { src?: string }[] }

/** `/products.json` d'une boutique Shopify → tableau au format de l'export produits (sans stock : non public). */
export function fromShopifyJson(pages: { products?: ShProduct[] }[], name = 'Boutique Shopify'): RawTable {
  const headers = ['URL handle', 'Title', 'Description', 'Type', 'Tags', 'SKU', 'Option1 value', 'Option2 value', 'Price', 'Inventory quantity', 'Product ID', 'Variant ID', 'Image Src'];
  const rows: RawTable['rows'] = [];
  for (const page of pages) {
    for (const p of page.products ?? []) {
      const image = [...new Set([p.image?.src, ...(p.images ?? []).map((x) => x.src)].filter((u): u is string => !!u))].join(' ');
      for (const v of p.variants?.length ? p.variants : [{} as ShVariant]) {
        const o1 = v.option1 && v.option1 !== 'Default Title' ? v.option1 : '';
        rows.push([p.handle ?? '', p.title?.trim() ?? '', p.body_html ?? '', p.product_type ?? '', Array.isArray(p.tags) ? p.tags.join(', ') : p.tags ?? '', v.sku ?? '', o1, v.option2 ?? '', v.price ?? '', v.inventory_quantity ?? '', String(p.id ?? ''), String(v.id ?? ''), image]);
      }
    }
  }
  return { name, headers, rows, source: 'paste', platform: 'shopify' };
}

// ------------------------------------------------------------------ export vers la boutique
export interface EshopExportRow {
  model: { id: string; name: string; description?: string; collection?: string; categoryLabel?: string;
    /** Adresses publiques des photos (la première = principale) : écrites pour les produits créés par le fichier. */
    images?: string[] };
  variant: { id?: string; label: string; size?: string; sku?: string; pricePublicCents: number; eshop?: { platform: EshopPlatform; productId?: string; variantId?: string; handle?: string } };
  /** Pièces disponibles à la vente en ligne (à l'atelier, non réservées). */
  stock: number;
}

export const slugify = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
const optionValue = (v: EshopExportRow['variant']) => [v.label !== 'Unique' ? v.label : '', v.size && v.size !== v.label ? v.size : ''].filter(Boolean).join(' ');

/** Nom de l'option d'un modèle : « Taille » si toutes ses déclinaisons ressemblent à des tailles (52, T54, 45 cm, S/M/L), sinon « Variante ». */
const optionNameOf = (group: EshopExportRow[], forced?: string) =>
  forced ?? (group.every((r) => /^(t\.?\s?)?\d+([.,]\d+)?\s?(cm|mm)?$|^(xs|s|m|l|xl|unique)$/i.test(optionValue(r.variant).trim() || r.variant.label)) ? 'Taille' : 'Variante');

const urlSlug = (name: string) => { const x = slugify(name); return x.length >= 3 ? x : `${x || 'bijou'}-${Math.random().toString(36).slice(2, 6)}`; };
/** Tags Squarespace (≤ 80 caractères chacun, séparés par des virgules) : catégorie et collection. */
const tags = (m: EshopExportRow['model']) => [m.categoryLabel, m.collection].filter(Boolean).map((t) => t!.replace(/,/g, ' ').slice(0, 80)).join(', ');

function groupByModel(rows: EshopExportRow[]) {
  const out = new Map<string, EshopExportRow[]>();
  for (const r of rows) (out.get(r.model.id) ?? out.set(r.model.id, []).get(r.model.id)!).push(r);
  return [...out.values()];
}

/**
 * Fichier d'import produits Squarespace (Commerce → Produits → Importer). Produits déjà liés (identifiants repris
 * d'un import Squarespace) : mis à jour (prix, stock) ; nouveaux : créés masqués, à vérifier avant publication.
 */
export function squarespaceProductsGrid(rows: EshopExportRow[], opts: { productPage?: string; optionName?: string } = {}) {
  // Règles du gabarit Squarespace : type « Physical », prix avec point et 2 décimales, URL 3-200 caractères (tirets),
  // titre ≤ 200, SKU ≤ 60, « Product Page » = page boutique existante (vide : page non liée), catégories = slugs
  // existants (laissées vides : la catégorie et la collection partent en tags), Visible Yes/No.
  // Produits liés (identifiants gardés) : mis à jour ; les autres : créés masqués.
  const headers = ['Product ID [Non Editable]', 'Variant ID [Non Editable]', 'Product Type [Non Editable]', 'Product Page', 'Product URL', 'Title', 'Description', 'SKU', 'Option Name 1', 'Option Value 1', 'Option Name 2', 'Option Value 2', 'Option Name 3', 'Option Value 3', 'Price', 'Sale Price', 'On Sale', 'Stock', 'Categories', 'Tags', 'Weight', 'Length', 'Width', 'Height', 'Visible', 'Hosted Image URLs'];
  const out: string[][] = [];
  for (const group of groupByModel(rows)) {
    const withOptions = group.length > 1 || group.some((r) => optionValue(r.variant));
    const linked = group.find((r) => r.variant.eshop?.platform === 'squarespace');
    group.forEach((r, i) => {
      const first = i === 0;
      const sq = r.variant.eshop?.platform === 'squarespace' ? r.variant.eshop : undefined;
      out.push([
        linked?.variant.eshop?.productId ?? '', sq?.variantId ?? '', 'Physical',
        first ? opts.productPage ?? '' : '', first ? linked?.variant.eshop?.handle ?? urlSlug(r.model.name) : '', first ? r.model.name.slice(0, 200) : '', first ? r.model.description ?? '' : '',
        (r.variant.sku ?? '').slice(0, 60), withOptions ? optionNameOf(group, opts.optionName) : '', withOptions ? optionValue(r.variant) || r.variant.label : '', '', '', '', '',
        (r.variant.pricePublicCents / 100).toFixed(2), '', 'No', String(Math.max(0, r.stock)), '', first ? tags(r.model) : '',
        '', '', '', '', first ? (linked ? 'Yes' : 'No') : '',
        // Images : première ligne du produit, nouveaux produits seulement (Squarespace ne les lit qu'à la création)
        first && !linked ? (r.model.images ?? []).join(' ') : '',
      ]);
    });
  }
  return { headers, rows: out };
}

/**
 * Fichier d'import produits Shopify (Produits → Importer, cocher « Remplacer les produits ayant le même identifiant »).
 * Les produits liés gardent leur handle ; les nouveaux sont créés en brouillon.
 */
export function shopifyProductsGrid(rows: EshopExportRow[], opts: { vendor?: string; optionName?: string } = {}) {
  const headers = ['Title', 'URL handle', 'Description', 'Vendor', 'Type', 'Tags', 'Published on online store', 'Status', 'SKU', 'Option1 name', 'Option1 value', 'Price', 'Inventory tracker', 'Inventory quantity', 'Continue selling when out of stock', 'Requires shipping'];
  const out: string[][] = [];
  for (const group of groupByModel(rows)) {
    const linked = group.find((r) => r.variant.eshop?.platform === 'shopify' && r.variant.eshop.handle);
    const handle = linked?.variant.eshop?.handle ?? slugify(group[0]!.model.name);
    const withOptions = group.length > 1 || group.some((r) => optionValue(r.variant));
    group.forEach((r, i) => {
      const first = i === 0;
      out.push([
        first ? r.model.name : '', handle, first ? r.model.description ?? '' : '', first ? opts.vendor ?? '' : '', first ? r.model.categoryLabel ?? '' : '', first ? r.model.collection ?? '' : '',
        first ? (linked ? 'true' : 'false') : '', first ? (linked ? 'active' : 'draft') : '',
        r.variant.sku ?? '', first ? (withOptions ? optionNameOf(group, opts.optionName) : 'Title') : '', withOptions ? optionValue(r.variant) || r.variant.label : 'Default Title',
        (r.variant.pricePublicCents / 100).toFixed(2), 'shopify', String(Math.max(0, r.stock)), 'deny', 'true',
      ]);
    });
  }
  return { headers, rows: out };
}

/** Texte brut d'une description HTML de boutique en ligne. */
export function htmlToText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, '’')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}

// ------------------------------------------------------------------ WooCommerce
// Formats à confirmer sur de vrais fichiers (docs/11_ESHOP.md §3) : l'exportateur de produits écrit ses en-têtes
// dans la langue de l'administration WordPress (anglais ou français), d'où les deux libellés pour chaque colonne.
const WOO = {
  id: ['ID'], type: ['Type'], sku: ['SKU', 'UGS'], name: ['Name', 'Nom'], short: ['Short description', 'Description courte'], desc: ['Description'],
  stock: ['Stock'], regular: ['Regular price', 'Tarif régulier', 'Prix régulier'], cats: ['Categories', 'Catégories'], parent: ['Parent'],
  attr1: ['Attribute 1 value(s)', 'Valeur(s) de l’attribut 1', 'Valeurs de l’attribut 1'], attr2: ['Attribute 2 value(s)', 'Valeur(s) de l’attribut 2', 'Valeurs de l’attribut 2'],
  // statistiques → commandes (« Télécharger ») : une ligne par commande, produits listés dans une cellule
  order: ['Order #', 'Commande n°', 'N° de commande', 'Commande'], date: ['Date'], status: ['Status', 'État', 'Statut'], customer: ['Customer', 'Client'],
  products: ['Product(s)', 'Produit(s)'], items: ['Items sold', 'Articles vendus'], net: ['Net sales', 'Ventes nettes', 'Net Sales'],
};
const anyOf = (headers: string[], names: string[]) => names.some((n) => has(headers, n));
function isWooProducts(headers: string[]) { return anyOf(headers, WOO.regular) && anyOf(headers, WOO.type) && anyOf(headers, WOO.parent); }
function isWooOrders(headers: string[]) { return anyOf(headers, WOO.products) && anyOf(headers, WOO.items); }

/** Lecteur de colonnes tolérant (plusieurs libellés possibles). */
function reader(t: RawTable) {
  const idx = (names: string[]) => { for (const n of names) { const i = t.headers.findIndex((h) => norm(h) === norm(n)); if (i >= 0) return i; } return -1; };
  const cache = new Map<string[], number>();
  return (row: unknown[], names: string[]) => {
    let i = cache.get(names);
    if (i === undefined) { i = idx(names); cache.set(names, i); }
    return i < 0 ? '' : String(row[i] ?? '').trim();
  };
}
/** « Bijoux > Bagues, Nouveautés » → « Bagues ». */
const wooCategory = (raw: string) => raw.split(',')[0]?.split('>').pop()?.trim() ?? '';
/** Prix WooCommerce : « 75 », « 75.00 » ou « 75,00 » selon la boutique. */
const wooPrice = (raw: string) => raw.replace(/\s/g, '');

/**
 * Export produits WooCommerce (Produits → Exporter) → une ligne par déclinaison, au format commun :
 * produit variable = son nom, puis ses variations (rattachées par « Parent » : id:123 ou référence du parent).
 * Produits groupés et externes ignorés.
 */
function normalizeWooProducts(t: RawTable): RawTable {
  const c = reader(t);
  const headers = ['Title', 'Description', 'Option Value 1', 'Price', 'Stock', 'SKU', 'Categories', 'Product ID', 'Variant ID'];
  const rows: RawTable['rows'] = [];
  const typeOf = (r: unknown[]) => norm(c(r, WOO.type));
  const variations = t.rows.filter((r) => /\bvariation\b/.test(typeOf(r)));
  const used = new Set<unknown[]>();
  const value = (r: unknown[]) => [c(r, WOO.attr1), c(r, WOO.attr2)].filter(Boolean).join(' ');
  const text = (r: unknown[]) => (c(r, WOO.short) || c(r, WOO.desc)).replace(/\\n/g, '\n');
  for (const r of t.rows) {
    const type = typeOf(r), name = c(r, WOO.name);
    if (!name || /\bvariation\b|grouped|groupe|external|externe/.test(type)) continue;
    const id = c(r, WOO.id), sku = c(r, WOO.sku), cat = wooCategory(c(r, WOO.cats));
    if (/variable/.test(type)) {
      const kids = variations.filter((v) => { const p = norm(c(v, WOO.parent)); return (id && p === norm(`id:${id}`)) || (sku && p === norm(sku)); });
      kids.forEach((v, i) => {
        used.add(v);
        rows.push([i ? '' : name, i ? '' : text(r), value(v) || c(v, WOO.name).replace(name, '').replace(/^\s*[-–]\s*/, ''), wooPrice(c(v, WOO.regular) || c(r, WOO.regular)), c(v, WOO.stock), c(v, WOO.sku), i ? '' : cat, id, c(v, WOO.id)]);
      });
      if (kids.length) continue;
    }
    rows.push([name, text(r), '', wooPrice(c(r, WOO.regular)), c(r, WOO.stock), sku, cat, id, id]);
  }
  // variations dont le parent n'est pas dans le fichier : leur nom porte celui du modèle (« Bague Lune - 52 »)
  for (const v of variations) {
    if (used.has(v)) continue;
    const [model, ...rest] = c(v, WOO.name).split(/\s[-–]\s/);
    rows.push([model ?? '', '', value(v) || rest.join(' '), wooPrice(c(v, WOO.regular)), c(v, WOO.stock), c(v, WOO.sku), '', c(v, WOO.parent).replace(/^id:/i, ''), c(v, WOO.id)]);
  }
  return { ...t, headers, rows, platform: 'woocommerce' };
}

/**
 * Statistiques → Commandes de WooCommerce (bouton « Télécharger ») : une ligne par commande, produits dans une cellule.
 * Dépliée en une ligne par produit. Les quantités par produit ne sont pas détaillées : un seul produit = tous les
 * articles vendus, au prix net ; plusieurs produits = un de chaque, au prix du catalogue.
 */
function normalizeWooOrders(t: RawTable): RawTable {
  const c = reader(t);
  const headers = ['Order ID', 'Date', 'Customer', 'Item', 'Quantity', 'Price', 'Status'];
  const rows: RawTable['rows'] = [];
  for (const r of t.rows) {
    const ref = c(r, WOO.order).replace(/^#/, '');
    const products = c(r, WOO.products).split(/,\s+(?=\S)/).map((x) => x.trim()).filter(Boolean);
    if (!ref || !products.length) continue;
    const items = Math.max(1, Math.round(Number(c(r, WOO.items).replace(',', '.')) || 1));
    const net = Number(c(r, WOO.net).replace(/[^\d,.-]/g, '').replace(',', '.'));
    const single = products.length === 1;
    products.forEach((p) => rows.push([ref, c(r, WOO.date), c(r, WOO.customer), p, String(single ? items : 1), single && net > 0 ? (net / items).toFixed(2) : '', c(r, WOO.status)]));
  }
  return { ...t, headers, rows, platform: 'woocommerce' };
}

/**
 * Fichier d'import produits WooCommerce (Produits → Importer, cocher « Mettre à jour les produits existants ») :
 * en-têtes anglais, reconnus par l'importateur quelle que soit la langue. Seuls prix, stock, nom et déclinaisons
 * sont écrits : descriptions, photos et catégories de la boutique ne sont jamais écrasées.
 * Produits liés (identifiants repris d'un import WooCommerce) : mis à jour ; nouveaux : créés en brouillon.
 */
export function wooProductsGrid(rows: EshopExportRow[], opts: { optionName?: string } = {}) {
  const headers = ['ID', 'Type', 'SKU', 'Name', 'Published', 'In stock?', 'Stock', 'Regular price', 'Parent', 'Attribute 1 name', 'Attribute 1 value(s)', 'Attribute 1 visible', 'Attribute 1 global'];
  const out: string[][] = [];
  const price = (r: EshopExportRow) => (r.variant.pricePublicCents / 100).toFixed(2);
  const stock = (r: EshopExportRow) => [r.stock > 0 ? '1' : '0', String(Math.max(0, r.stock))];
  for (const group of groupByModel(rows)) {
    const woo = (r: EshopExportRow) => (r.variant.eshop?.platform === 'woocommerce' ? r.variant.eshop : undefined);
    const linked = group.find((r) => woo(r)?.productId);
    const published = linked ? '1' : '-1';
    const withOptions = group.length > 1 || group.some((r) => optionValue(r.variant));
    const m = group[0]!.model;
    if (!withOptions) {
      const r = group[0]!;
      out.push([woo(r)?.variantId ?? woo(r)?.productId ?? '', 'simple', r.variant.sku ?? '', m.name, published, ...stock(r), price(r), '', '', '', '', '']);
      continue;
    }
    const name = optionNameOf(group, opts.optionName);
    const productId = linked ? woo(linked)!.productId! : '';
    // nouveau produit variable : référence de parent propre à OrfèSync, pour y rattacher les variations
    const parentSku = productId ? '' : `OS-${slugify(m.name).slice(0, 40) || m.id.slice(0, 8)}`;
    const values = group.map((r) => optionValue(r.variant) || r.variant.label);
    out.push([productId, 'variable', parentSku, m.name, published, '', '', '', '', name, values.join(', '), '1', '0']);
    group.forEach((r, i) => {
      out.push([woo(r)?.productId === productId && woo(r)?.variantId !== productId ? woo(r)?.variantId ?? '' : '', 'variation', r.variant.sku ?? '', `${m.name} - ${values[i]}`, '1', ...stock(r), price(r), productId ? `id:${productId}` : parentSku, name, values[i]!, '', '0']);
    });
  }
  return { headers, rows: out };
}

// ------------------------------------------------------------------ Etsy
/**
 * Exports à remettre au format commun avant l'import : produits et commandes WooCommerce (voir plus haut), puis
 * annonces Etsy (Gérer ma boutique → Paramètres → Options → Télécharger les données → Annonces) : une ligne par annonce,
 * déclinaisons listées dans « VARIATION n VALUES ». Mis au format de l'export produits : une ligne par déclinaison.
 * Le stock d'une annonce à déclinaisons n'est pas détaillé : il n'est repris que pour les annonces sans déclinaison.
 */
export function normalizeEshopTable(t: RawTable): RawTable {
  if (isWooProducts(t.headers)) return normalizeWooProducts(t);
  if (isWooOrders(t.headers)) return normalizeWooOrders(t);
  if (detectEshop(t.headers) === 'shopify') return foldShopifyImageRows(t);
  if (detectEshop(t.headers) !== 'etsy' || !has(t.headers, 'TITLE')) return t;
  const col = (row: unknown[], name: string) => { const i = t.headers.findIndex((h) => norm(h) === norm(name)); return i < 0 ? '' : String(row[i] ?? '').trim(); };
  const headers = ['Title', 'Description', 'Option Value 1', 'Price', 'Stock', 'SKU', 'Métal', 'Tags', 'Images'];
  const rows: RawTable['rows'] = [];
  for (const r of t.rows) {
    const title = col(r, 'TITLE');
    if (!title) continue;
    const images = Array.from({ length: 10 }, (_, i) => col(r, `IMAGE${i + 1}`)).filter(Boolean).join(' ');
    const values = [1, 2].flatMap((n) => col(r, `VARIATION ${n} VALUES`).split(',').map((x) => x.trim()).filter(Boolean));
    const metal = col(r, 'MATERIALS').split(',').map((x) => matchOption(x, METALS)).find((x) => x && x !== 'other');
    const metalLabel = METALS.find((m) => m.value === metal)?.label ?? '';
    const base = [title, col(r, 'DESCRIPTION')];
    if (!values.length) rows.push([...base, '', col(r, 'PRICE'), col(r, 'QUANTITY'), col(r, 'SKU'), metalLabel, col(r, 'TAGS'), images]);
    else values.forEach((v, i) => rows.push([i ? '' : title, i ? '' : col(r, 'DESCRIPTION'), v, col(r, 'PRICE'), '', i ? '' : col(r, 'SKU'), metalLabel, i ? '' : col(r, 'TAGS'), i ? '' : images]));
  }
  return { ...t, headers, rows, platform: 'etsy' };
}

/**
 * Export produits Shopify : les images secondaires sont sur des lignes à part (handle + image, sans prix ni SKU ni
 * option). Elles rejoignent la première ligne du produit (images séparées par des espaces) au lieu de devenir des
 * déclinaisons vides.
 */
function foldShopifyImageRows(t: RawTable): RawTable {
  const idx = (...names: string[]) => t.headers.findIndex((h) => names.some((n) => norm(h) === norm(n)));
  const iHandle = idx('Handle', 'URL handle');
  const iImage = idx('Image Src', 'Product image URL');
  if (iHandle < 0 || iImage < 0) return t;
  const others = [idx('Variant Price', 'Price'), idx('Variant SKU', 'SKU'), idx('Option1 Value', 'Option1 value'), idx('Title')].filter((i) => i >= 0);
  const first = new Map<string, unknown[]>();
  const rows: RawTable['rows'] = [];
  for (const r of t.rows) {
    const handle = String(r[iHandle] ?? '').trim();
    const image = String(r[iImage] ?? '').trim();
    const head = handle ? first.get(handle) : undefined;
    if (head && image && others.every((i) => !String(r[i] ?? '').trim())) {
      head[iImage] = [String(head[iImage] ?? '').trim(), image].filter(Boolean).join(' ');
      continue;
    }
    const copy = [...r];
    if (handle && !head) first.set(handle, copy);
    rows.push(copy as RawTable['rows'][number]);
  }
  return rows.length === t.rows.length ? t : { ...t, rows };
}

/**
 * Etsy n'importe pas de fichier : liste des quantités à reporter à la main (Gérer ma boutique → Annonces),
 * dans l'ordre alphabétique, avec la référence pour s'y retrouver.
 */
export function etsyStockGrid(rows: EshopExportRow[]) {
  const headers = ['Annonce', 'Déclinaison', 'Référence (SKU)', 'Prix (€)', 'Quantité à indiquer'];
  return { headers, rows: rows.map((r) => [r.model.name, r.variant.label !== 'Unique' ? r.variant.label : '', r.variant.sku ?? '', (r.variant.pricePublicCents / 100).toFixed(2).replace('.', ','), String(Math.max(0, r.stock))]) };
}
