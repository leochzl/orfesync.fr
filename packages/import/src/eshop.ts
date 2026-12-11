/**
 * Boutiques en ligne (docs/11_ESHOP.md) : reconnaissance des exports Squarespace et Shopify,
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
  if (has(headers, 'Product ID [Non Editable]') || has(headers, 'Product Page', 'Option Value 1')) return 'squarespace';
  // Commandes Squarespace : « Order ID » + colonnes « Lineitem … » (Shopify : « Name » + « Id »)
  if (has(headers, 'Order ID', 'Lineitem name') || has(headers, 'Channel Order Number')) return 'squarespace';
  if (has(headers, 'TITLE', 'CURRENCY_CODE') || has(headers, 'Sale Date', 'Item Name') || has(headers, 'Sale Date', 'Buyer')) return 'etsy';
  if (has(headers, 'Handle') || has(headers, 'URL handle') || has(headers, 'Lineitem name')) return 'shopify';
  return undefined;
}

/** En-têtes d'export sans équivalent OrfèSync : poids d'expédition (kg), images, visibilité, promotions… */
export const ESHOP_IGNORED = /^(currency code|materials|image\d+|variation \d (type|name|values)|product type( non editable)?|visible|hosted image urls?|on sale|sale price|compare at price|weight|length|width|height|product page|option(1|2|3)? name( \d)?|option name \d|image .*|variant image.*|seo .*|google shopping .*|gift card|charge tax|tax code|requires shipping|fulfillment service|inventory tracker|continue selling when out of stock|weight unit for display|weight value grams|variant grams|status|published.*|vendor|cost per item)$/;

const money = (cents: unknown) => (typeof cents === 'number' ? (cents / 100).toFixed(2) : String(cents ?? ''));

// ------------------------------------------------------------------ catalogue public (JSON)
interface SqVariant { id?: string; sku?: string; price?: number; priceMoney?: { value?: string }; qtyInStock?: number; unlimited?: boolean; attributes?: Record<string, string> }
interface SqItem { id?: string; title?: string; urlId?: string; body?: string; excerpt?: string; categories?: string[]; tags?: string[]; structuredContent?: { variants?: SqVariant[] }; variants?: SqVariant[] }

/** Page boutique Squarespace lue au format JSON (`/shop?format=json`) → tableau au format de l'export produits. */
export function fromSquarespaceJson(pages: { items?: SqItem[] }[], name = 'Boutique Squarespace'): RawTable {
  const headers = ['Product ID [Non Editable]', 'Variant ID [Non Editable]', 'Product URL', 'Title', 'Description', 'SKU', 'Option Value 1', 'Option Value 2', 'Price', 'Stock', 'Categories', 'Tags'];
  const rows: RawTable['rows'] = [];
  for (const page of pages) {
    for (const it of page.items ?? []) {
      const variants = it.structuredContent?.variants ?? it.variants ?? [];
      for (const v of variants.length ? variants : [{} as SqVariant]) {
        const opts = Object.values(v.attributes ?? {});
        rows.push([
          it.id ?? '', v.id ?? '', it.urlId ?? '', it.title?.trim() ?? '', it.body ?? it.excerpt ?? '', v.sku ?? '', opts[0] ?? '', opts[1] ?? '',
          v.priceMoney?.value ?? money(v.price), v.unlimited ? 'Unlimited' : v.qtyInStock ?? '', (it.categories ?? []).join(', '), (it.tags ?? []).join(', '),
        ]);
      }
    }
  }
  return { name, headers, rows, source: 'paste', platform: 'squarespace' };
}

interface ShVariant { id?: number | string; sku?: string; price?: string; option1?: string | null; option2?: string | null; title?: string; inventory_quantity?: number }
interface ShProduct { id?: number | string; title?: string; handle?: string; body_html?: string; product_type?: string; tags?: string | string[]; variants?: ShVariant[] }

/** `/products.json` d'une boutique Shopify → tableau au format de l'export produits (sans stock : non public). */
export function fromShopifyJson(pages: { products?: ShProduct[] }[], name = 'Boutique Shopify'): RawTable {
  const headers = ['URL handle', 'Title', 'Description', 'Type', 'Tags', 'SKU', 'Option1 value', 'Option2 value', 'Price', 'Inventory quantity', 'Product ID', 'Variant ID'];
  const rows: RawTable['rows'] = [];
  for (const page of pages) {
    for (const p of page.products ?? []) {
      for (const v of p.variants?.length ? p.variants : [{} as ShVariant]) {
        const o1 = v.option1 && v.option1 !== 'Default Title' ? v.option1 : '';
        rows.push([p.handle ?? '', p.title?.trim() ?? '', p.body_html ?? '', p.product_type ?? '', Array.isArray(p.tags) ? p.tags.join(', ') : p.tags ?? '', v.sku ?? '', o1, v.option2 ?? '', v.price ?? '', v.inventory_quantity ?? '', String(p.id ?? ''), String(v.id ?? '')]);
      }
    }
  }
  return { name, headers, rows, source: 'paste', platform: 'shopify' };
}

// ------------------------------------------------------------------ export vers la boutique
export interface EshopExportRow {
  model: { id: string; name: string; description?: string; collection?: string; categoryLabel?: string };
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
        '', '', '', '', first ? (linked ? 'Yes' : 'No') : '', '',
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

// ------------------------------------------------------------------ Etsy
/**
 * Annonces Etsy (Gérer ma boutique → Paramètres → Options → Télécharger les données → Annonces) : une ligne par annonce,
 * déclinaisons listées dans « VARIATION n VALUES ». Mis au format de l'export produits : une ligne par déclinaison.
 * Le stock d'une annonce à déclinaisons n'est pas détaillé : il n'est repris que pour les annonces sans déclinaison.
 */
export function normalizeEshopTable(t: RawTable): RawTable {
  if (detectEshop(t.headers) !== 'etsy' || !has(t.headers, 'TITLE')) return t;
  const col = (row: unknown[], name: string) => { const i = t.headers.findIndex((h) => norm(h) === norm(name)); return i < 0 ? '' : String(row[i] ?? '').trim(); };
  const headers = ['Title', 'Description', 'Option Value 1', 'Price', 'Stock', 'SKU', 'Métal', 'Tags'];
  const rows: RawTable['rows'] = [];
  for (const r of t.rows) {
    const title = col(r, 'TITLE');
    if (!title) continue;
    const values = [1, 2].flatMap((n) => col(r, `VARIATION ${n} VALUES`).split(',').map((x) => x.trim()).filter(Boolean));
    const metal = col(r, 'MATERIALS').split(',').map((x) => matchOption(x, METALS)).find((x) => x && x !== 'other');
    const metalLabel = METALS.find((m) => m.value === metal)?.label ?? '';
    const base = [title, col(r, 'DESCRIPTION')];
    if (!values.length) rows.push([...base, '', col(r, 'PRICE'), col(r, 'QUANTITY'), col(r, 'SKU'), metalLabel, col(r, 'TAGS')]);
    else values.forEach((v, i) => rows.push([i ? '' : title, i ? '' : col(r, 'DESCRIPTION'), v, col(r, 'PRICE'), '', i ? '' : col(r, 'SKU'), metalLabel, i ? '' : col(r, 'TAGS')]));
  }
  return { ...t, headers, rows, platform: 'etsy' };
}

/**
 * Etsy n'importe pas de fichier : liste des quantités à reporter à la main (Gérer ma boutique → Annonces),
 * dans l'ordre alphabétique, avec la référence pour s'y retrouver.
 */
export function etsyStockGrid(rows: EshopExportRow[]) {
  const headers = ['Annonce', 'Déclinaison', 'Référence (SKU)', 'Prix (€)', 'Quantité à indiquer'];
  return { headers, rows: rows.map((r) => [r.model.name, r.variant.label !== 'Unique' ? r.variant.label : '', r.variant.sku ?? '', (r.variant.pricePublicCents / 100).toFixed(2).replace('.', ','), String(Math.max(0, r.stock))]) };
}
