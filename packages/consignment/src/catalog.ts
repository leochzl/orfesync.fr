/**
 * Catalogue de dépôt et page de gestion boutique (docs/15_CATALOGUE_DEPOT.md).
 * TypeScript pur : construction du contenu publié (filtré : jamais de coût, de prix pro ni de commission),
 * regroupement pièces → modèles → déclinaisons, choix automatique de la vue.
 */

export type CatalogMetal = 'au' | 'ag' | 'pt' | 'pd' | 'brass' | 'other' | string;

export interface CatalogWorkshop {
  /** Nom commercial. */
  name: string;
  /** Adresse publique du logo (copie publique), si l'atelier en a un. */
  logo?: string;
  /** Couleur d'accent `#rrggbb`. */
  accent?: string;
  city?: string;
  instagram?: string;
  website?: string;
}

export interface CatalogVariant {
  id: string;
  label: string;
  size?: string;
  metal?: CatalogMetal;
  fineness?: number;
  finish?: string;
  /** Poids indicatif (mg) : seulement si l'atelier l'a choisi (masqué par défaut). */
  weightMg?: number;
  pricePublicCents: number;
}

export interface CatalogModel {
  id: string;
  name: string;
  collection?: string;
  category?: string;
  description?: string;
  /** Adresses publiques des photos (10 au plus), la première = principale. */
  photos: string[];
  variants: CatalogVariant[];
}

export interface CatalogPiece {
  ref: string;
  label: string;
  pricePublicCents: number;
  modelId?: string;
  variantId?: string;
  /** Photo propre à la pièce (sinon celles du modèle). */
  photo?: string;
}

export interface CatalogSale {
  ref: string;
  at: string;
  source: 'portal' | 'statement' | 'return';
}

/**
 * Contenu publié v2 (catalogue public et page de gestion). Compatible avec le portail v1 pour `pieces`, `sold`,
 * `publishedAt`, `status`, `cancelHours` (mêmes noms).
 */
export interface CatalogPayload {
  v: 2;
  workshop: CatalogWorkshop;
  shop: string;
  number: string;
  startDate: string;
  dueDate: string;
  publishedAt: string;
  status: 'active' | 'returning';
  cancelHours: number;
  models: CatalogModel[];
  pieces: CatalogPiece[];
  sold: CatalogSale[];
  /** Lien du catalogue public (affiché sur la page de gestion). */
  catalogUrl?: string;
}

/* ------------------------------------------------------------------ construction */

export interface BuildInput {
  workshop: CatalogWorkshop;
  shop: string;
  number: string;
  startDate: string;
  dueDate: string;
  status: 'active' | 'returning';
  cancelHours: number;
  /** Pièces du dépôt (hors pièces revenues). Champs en trop ignorés. */
  pieces: { ref: string; label: string; pricePublicCents: number; modelId?: string; variantId?: string; photo?: string }[];
  models: { id: string; name: string; collection?: string; category?: string; description?: string; photos: string[] }[];
  variants: { id: string; modelId: string; label: string; size?: string; metal?: string; fineness?: number; finish?: string; refWeightMg?: number; pricePublicCents: number }[];
  sold: CatalogSale[];
  showWeight?: boolean;
  catalogUrl?: string;
  now?: Date;
}

const MAX_PHOTOS = 10;
const clean = (s: string | undefined) => (s && s.trim() ? s.trim() : undefined);

/** Construit le contenu publié en ne recopiant QUE les champs autorisés (liste blanche). */
export function buildCatalogPayload(input: BuildInput): CatalogPayload {
  const modelIds = new Set(input.pieces.map((p) => p.modelId).filter((x): x is string => !!x));
  const variantIds = new Set(input.pieces.map((p) => p.variantId).filter((x): x is string => !!x));
  const models: CatalogModel[] = input.models
    .filter((m) => modelIds.has(m.id))
    .map((m) => {
      const variants = input.variants
        .filter((v) => v.modelId === m.id && variantIds.has(v.id))
        .map((v): CatalogVariant => {
          const out: CatalogVariant = { id: v.id, label: v.label, pricePublicCents: v.pricePublicCents };
          if (clean(v.size)) out.size = clean(v.size);
          if (v.metal) out.metal = v.metal;
          if (v.fineness) out.fineness = v.fineness;
          if (clean(v.finish)) out.finish = clean(v.finish);
          if (input.showWeight && v.refWeightMg) out.weightMg = v.refWeightMg;
          return out;
        });
      const out: CatalogModel = { id: m.id, name: m.name, photos: m.photos.filter(Boolean).slice(0, MAX_PHOTOS), variants };
      if (clean(m.collection)) out.collection = clean(m.collection);
      if (m.category) out.category = m.category;
      if (clean(m.description)) out.description = clean(m.description);
      return out;
    });
  const w = input.workshop;
  const workshop: CatalogWorkshop = { name: w.name };
  if (w.logo) workshop.logo = w.logo;
  if (w.accent && /^#[0-9a-f]{6}$/i.test(w.accent)) workshop.accent = w.accent;
  if (clean(w.city)) workshop.city = clean(w.city);
  if (clean(w.instagram)) workshop.instagram = clean(w.instagram);
  if (clean(w.website)) workshop.website = clean(w.website);
  return {
    v: 2,
    workshop,
    shop: input.shop,
    number: input.number,
    startDate: input.startDate,
    dueDate: input.dueDate,
    publishedAt: (input.now ?? new Date()).toISOString(),
    status: input.status,
    cancelHours: input.cancelHours,
    models,
    pieces: input.pieces.map((p) => {
      const out: CatalogPiece = { ref: p.ref, label: p.label, pricePublicCents: p.pricePublicCents };
      if (p.modelId) out.modelId = p.modelId;
      if (p.variantId) out.variantId = p.variantId;
      if (p.photo) out.photo = p.photo;
      return out;
    }),
    sold: input.sold.map((s) => ({ ref: s.ref, at: s.at, source: s.source })),
    ...(input.catalogUrl ? { catalogUrl: input.catalogUrl } : {}),
  };
}

/* ------------------------------------------------------------------ compatibilité v1 */

export interface PortalPayloadV1 {
  v: 1;
  workshop: string;
  shop: string;
  number: string;
  startDate: string;
  dueDate: string;
  publishedAt: string;
  status: 'active' | 'returning';
  pieces: { ref: string; label: string; pricePublicCents: number; photo?: string }[];
  sold: CatalogSale[];
  cancelHours: number;
}

/** Portail publié avant la v2 : une « fiche » par libellé de pièce. */
export function upgradePayload(p: CatalogPayload | PortalPayloadV1): CatalogPayload {
  if (p.v === 2) return p;
  const byLabel = new Map<string, CatalogModel>();
  const pieces: CatalogPiece[] = p.pieces.map((x) => {
    let m = byLabel.get(x.label);
    if (!m) {
      m = { id: `v1-${byLabel.size + 1}`, name: x.label, photos: x.photo ? [x.photo] : [], variants: [{ id: `v1-${byLabel.size + 1}-v`, label: x.label, pricePublicCents: x.pricePublicCents }] };
      byLabel.set(x.label, m);
    }
    return { ref: x.ref, label: x.label, pricePublicCents: x.pricePublicCents, modelId: m.id, variantId: m.variants[0]!.id, ...(x.photo ? { photo: x.photo } : {}) };
  });
  return { v: 2, workshop: { name: p.workshop }, shop: p.shop, number: p.number, startDate: p.startDate, dueDate: p.dueDate, publishedAt: p.publishedAt, status: p.status, cancelHours: p.cancelHours, models: [...byLabel.values()], pieces, sold: p.sold };
}

/* ------------------------------------------------------------------ libellés */

const METALS: Record<string, string> = { au: 'Or', ag: 'Argent', pt: 'Platine', pd: 'Palladium', brass: 'Laiton', other: '' };

/** « Argent 925 », « Or 750 », « Laiton ». */
export function metalLabel(metal?: string, fineness?: number): string {
  if (!metal) return '';
  const name = METALS[metal] ?? metal;
  return fineness && metal !== 'brass' && metal !== 'other' ? `${name} ${fineness}` : name;
}

const CATEGORIES: Record<string, [string, string]> = {
  collier: ['Collier', 'Colliers'],
  bracelet: ['Bracelet', 'Bracelets'],
  bague: ['Bague', 'Bagues'],
  boucles: ['Boucles d’oreilles', 'Boucles d’oreilles'],
  cheville: ['Chaîne de cheville', 'Chaînes de cheville'],
  pendentif: ['Pendentif', 'Pendentifs'],
  broche: ['Broche', 'Broches'],
  porte_cles: ['Porte-clés', 'Porte-clés'],
  autre: ['Autre', 'Autres'],
};
export const categoryLabel = (c?: string, plural = false) => (c ? (CATEGORIES[c]?.[plural ? 1 : 0] ?? c) : '');

/** Détails d'une déclinaison, sans répéter son libellé : « 16 cm · Argent 925 · vermeil ». */
export function variantDetails(v: CatalogVariant): string[] {
  const label = v.label.toLowerCase();
  const parts: string[] = [];
  if (v.size && !label.includes(v.size.toLowerCase())) parts.push(v.size);
  const metal = metalLabel(v.metal, v.fineness);
  if (metal) parts.push(metal);
  if (v.finish && !label.includes(v.finish.toLowerCase())) parts.push(v.finish);
  return parts;
}

/* ------------------------------------------------------------------ regroupement */

const norm = (s: string) => s.trim().toUpperCase();

export interface CatalogVariantView extends CatalogVariant {
  available: CatalogPiece[];
  sold: CatalogPiece[];
}

export interface CatalogModelView extends CatalogModel {
  variants: CatalogVariantView[];
  available: number;
  soldCount: number;
  minPriceCents: number;
  maxPriceCents: number;
  /** Toutes les pièces du lot sont vendues : affiché en fin de liste, « Plus disponible ». */
  soldOut: boolean;
  /** Photos du modèle, ou à défaut celles des pièces. */
  gallery: string[];
}

/**
 * Regroupe les pièces par modèle puis par déclinaison. `soldRefs` : réf. vendues (normalisées ou non).
 * Ordre : modèles disponibles d'abord (ordre de publication), puis épuisés.
 */
export function groupCatalog(payload: CatalogPayload, soldRefs: Iterable<string>): CatalogModelView[] {
  const sold = new Set([...soldRefs].map(norm));
  const models = new Map(payload.models.map((m) => [m.id, m]));
  const orphanModels = new Map<string, CatalogModel>();
  const views = new Map<string, CatalogModelView>();
  const viewOf = (p: CatalogPiece): { mv: CatalogModelView; vv: CatalogVariantView } => {
    let m = p.modelId ? models.get(p.modelId) : undefined;
    if (!m) {
      const key = `x-${p.label}`;
      m = orphanModels.get(key) ?? { id: key, name: p.label, photos: [], variants: [{ id: `${key}-v`, label: p.label, pricePublicCents: p.pricePublicCents }] };
      orphanModels.set(key, m);
    }
    let mv = views.get(m.id);
    if (!mv) {
      mv = { ...m, variants: [], available: 0, soldCount: 0, minPriceCents: Infinity, maxPriceCents: 0, soldOut: false, gallery: [...m.photos] };
      views.set(m.id, mv);
    }
    const vid = (p.variantId && m.variants.some((v) => v.id === p.variantId) ? p.variantId : undefined) ?? m.variants[0]?.id ?? `${m.id}-v`;
    let vv = mv.variants.find((v) => v.id === vid);
    if (!vv) {
      const base = m.variants.find((v) => v.id === vid) ?? { id: vid, label: p.label, pricePublicCents: p.pricePublicCents };
      vv = { ...base, available: [], sold: [] };
      mv.variants.push(vv);
    }
    return { mv, vv };
  };
  for (const p of payload.pieces) {
    const { mv, vv } = viewOf(p);
    if (sold.has(norm(p.ref))) {
      vv.sold.push(p);
      mv.soldCount++;
    } else {
      vv.available.push(p);
      mv.available++;
      mv.minPriceCents = Math.min(mv.minPriceCents, p.pricePublicCents);
      mv.maxPriceCents = Math.max(mv.maxPriceCents, p.pricePublicCents);
    }
    if (p.photo && !mv.gallery.includes(p.photo) && mv.gallery.length < MAX_PHOTOS) mv.gallery.push(p.photo);
  }
  const out = [...views.values()];
  for (const mv of out) {
    mv.soldOut = mv.available === 0;
    if (mv.soldOut) {
      const prices = mv.variants.map((v) => v.pricePublicCents);
      mv.minPriceCents = Math.min(...prices);
      mv.maxPriceCents = Math.max(...prices);
    }
    // Ordre des déclinaisons : celui du modèle.
    const order = new Map((models.get(mv.id)?.variants ?? []).map((v, i) => [v.id, i]));
    mv.variants.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  }
  return [...out.filter((m) => !m.soldOut), ...out.filter((m) => m.soldOut)];
}

/** Vue par défaut : cartes si au moins 60 % des modèles ont une photo (docs/15_CATALOGUE_DEPOT.md §4.3). */
export function autoView(models: { gallery: string[] }[], threshold = 0.6): 'cards' | 'table' {
  if (!models.length) return 'table';
  const withPhoto = models.filter((m) => m.gallery.length > 0).length;
  return withPhoto / models.length >= threshold ? 'cards' : 'table';
}

/** Fourchette de prix des pièces disponibles (null si aucune). */
export function priceRange(models: CatalogModelView[]): { min: number; max: number } | null {
  const live = models.filter((m) => !m.soldOut);
  if (!live.length) return null;
  return { min: Math.min(...live.map((m) => m.minPriceCents)), max: Math.max(...live.map((m) => m.maxPriceCents)) };
}

/** Initiales pour le monogramme (« Atelier des Lices » → « AL »). */
export function monogram(name: string): string {
  const words = name.replace(/[’']/g, ' ').split(/\s+/).filter((w) => w.length > 2 || /^[A-ZÀ-Ý]/.test(w));
  const letters = (words.length ? words : name.split(/\s+/)).map((w) => w[0]!.toUpperCase());
  return (letters.length > 2 ? [letters[0], letters[letters.length - 1]] : letters).join('') || '·';
}

/* ------------------------------------------------------------------ notifications */

export interface SaleNotice {
  at: string;
  ref: string;
  kind: 'sale_declared' | 'sale_cancelled';
}

/**
 * E-mail « vente déclarée » à l'atelier (docs/15_CATALOGUE_DEPOT.md §5.1) : au plus un par heure.
 * `items` = déclarations / annulations postérieures au dernier e-mail ; `send` = on peut envoyer maintenant
 * (sinon le cron horaire s'en chargera).
 */
export function pendingNotice(events: SaleNotice[], lastSentAt: string | null, now: Date): { send: boolean; items: SaleNotice[] } {
  const since = lastSentAt ? Date.parse(lastSentAt) : 0;
  const items = events.filter((e) => Date.parse(e.at) > since).sort((a, b) => a.at.localeCompare(b.at));
  return { send: items.length > 0 && now.getTime() - since >= 3_600_000, items };
}

/* ------------------------------------------------------------------ couleur */

/** Couleur d'accent lisible sur fond blanc (`#rrggbb`), sinon `fallback` (grenat OrfèSync). */
export function readableAccent(c: string | undefined, fallback = '#7a2433'): string {
  if (!c || !/^#[0-9a-f]{6}$/i.test(c)) return fallback;
  const n = parseInt(c.slice(1), 16);
  const lum = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    })
    .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  return lum > 0.45 ? fallback : c.toLowerCase();
}
