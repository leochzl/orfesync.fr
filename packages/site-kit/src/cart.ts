/** Panier, frais de port, disponibilité (docs/17_SITE_BOUTIQUE.md §6). Tout est recalculé côté serveur. */
import type { CartLine, OrderLine, ShippingMethod, SiteCatalog, SiteProduct, SiteSettings, SiteVariant } from './types';

export const MAX_QTY_PER_LINE = 20;
export const MAX_LINES = 30;

export function formatPrice(cents: number, opts: { free?: string } = {}): string {
  if (cents === 0 && opts.free) return opts.free;
  const euros = cents / 100;
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(euros) ? 0 : 2 }).format(euros);
}

export interface VariantRef {
  product: SiteProduct;
  variant: SiteVariant;
}

/** Index déclinaison → produit. */
export function variantIndex(catalog: SiteCatalog): Map<string, VariantRef> {
  const m = new Map<string, VariantRef>();
  for (const product of catalog.products) for (const variant of product.variants) m.set(variant.id, { product, variant });
  return m;
}

/** Réservations en cours : commandes payées ou en paiement, pas encore reprises dans un catalogue publié. */
export interface Reservation {
  variantId: string;
  qty: number;
}

/** Disponibilité réelle par déclinaison = publiée − réservée (jamais négative). */
export function availability(catalog: SiteCatalog, reservations: Reservation[]): Map<string, number> {
  const held = new Map<string, number>();
  for (const r of reservations) held.set(r.variantId, (held.get(r.variantId) ?? 0) + r.qty);
  const m = new Map<string, number>();
  for (const p of catalog.products) for (const v of p.variants) m.set(v.id, Math.max(0, v.available - (held.get(v.id) ?? 0)));
  return m;
}

/** Produit encore achetable (au moins une déclinaison disponible, collection non archivée). */
export function isPurchasable(catalog: SiteCatalog, product: SiteProduct, avail?: Map<string, number>): boolean {
  if (product.collection && catalog.collections.find((c) => c.slug === product.collection)?.archived) return false;
  return product.variants.some((v) => (avail?.get(v.id) ?? v.available) > 0);
}

/** Prix « à partir de » d'un produit. */
export function priceFrom(product: SiteProduct): { cents: number; varies: boolean } {
  const prices = product.variants.map((v) => v.priceCents);
  if (!prices.length) return { cents: 0, varies: false };
  const min = Math.min(...prices);
  return { cents: min, varies: prices.some((p) => p !== min) };
}

/** Modes de livraison proposés pour un sous-total et un pays. */
export function shippingOptions(settings: SiteSettings, subtotalCents: number, country = 'FR'): (ShippingMethod & { finalCents: number })[] {
  return settings.shipping.methods
    .filter((m) => (!m.countries?.length || m.countries.includes(country)) && (m.pickup || settings.countries.includes(country)))
    .filter((m) => (m.minSubtotalCents == null || subtotalCents >= m.minSubtotalCents) && (m.maxSubtotalCents == null || subtotalCents < m.maxSubtotalCents))
    .map((m) => ({ ...m, finalCents: !m.pickup && settings.shipping.freeFromCents != null && subtotalCents >= settings.shipping.freeFromCents ? 0 : m.priceCents }));
}

export type CartError =
  | { kind: 'unknown'; variantId: string }
  | { kind: 'unavailable'; variantId: string; name: string; available: number }
  | { kind: 'archived'; variantId: string; name: string }
  | { kind: 'shipping' }
  | { kind: 'empty' }
  | { kind: 'too_many' };

export interface CartTotals {
  lines: OrderLine[];
  subtotalCents: number;
  shipping: (ShippingMethod & { finalCents: number }) | null;
  shippingCents: number;
  totalCents: number;
  errors: CartError[];
}

/** Regroupe les lignes d'une même déclinaison et borne les quantités. */
export function normalizeCart(lines: CartLine[]): CartLine[] {
  const m = new Map<string, number>();
  for (const l of lines) {
    if (!l || typeof l.variantId !== 'string') continue;
    const q = Math.floor(Number(l.qty));
    if (!Number.isFinite(q) || q <= 0) continue;
    m.set(l.variantId, Math.min(MAX_QTY_PER_LINE, (m.get(l.variantId) ?? 0) + q));
  }
  return [...m].map(([variantId, qty]) => ({ variantId, qty }));
}

/**
 * Totaux d'un panier contre le catalogue publié et la disponibilité réelle.
 * `methodId` absent : pas de mode choisi (le premier proposé sert à l'estimation, `shipping` reste null si aucun).
 */
export function cartTotals(input: { catalog: SiteCatalog; settings: SiteSettings; lines: CartLine[]; avail?: Map<string, number>; methodId?: string; country?: string }): CartTotals {
  const errors: CartError[] = [];
  const lines = normalizeCart(input.lines);
  if (!lines.length) errors.push({ kind: 'empty' });
  if (lines.length > MAX_LINES) errors.push({ kind: 'too_many' });
  const idx = variantIndex(input.catalog);
  const out: OrderLine[] = [];
  for (const l of lines.slice(0, MAX_LINES)) {
    const ref = idx.get(l.variantId);
    if (!ref) {
      errors.push({ kind: 'unknown', variantId: l.variantId });
      continue;
    }
    const name = ref.product.name;
    const archived = ref.product.collection && input.catalog.collections.find((c) => c.slug === ref.product.collection)?.archived;
    if (archived) {
      errors.push({ kind: 'archived', variantId: l.variantId, name });
      continue;
    }
    const available = input.avail?.get(l.variantId) ?? ref.variant.available;
    if (available < l.qty) errors.push({ kind: 'unavailable', variantId: l.variantId, name, available });
    out.push({
      productId: ref.product.id,
      variantId: ref.variant.id,
      name,
      variantLabel: ref.product.variants.length > 1 || ref.variant.label ? ref.variant.label || undefined : undefined,
      qty: l.qty,
      unitCents: ref.variant.priceCents,
      image: ref.product.images[0]?.url,
    });
  }
  const subtotalCents = out.reduce((s, l) => s + l.qty * l.unitCents, 0);
  const options = shippingOptions(input.settings, subtotalCents, input.country);
  const shipping = input.methodId ? options.find((o) => o.id === input.methodId) ?? null : null;
  if (input.methodId && !shipping) errors.push({ kind: 'shipping' });
  const shippingCents = shipping?.finalCents ?? 0;
  return { lines: out, subtotalCents, shipping, shippingCents, totalCents: subtotalCents + shippingCents, errors };
}

export function cartErrorMessage(e: CartError): string {
  switch (e.kind) {
    case 'unknown': return 'Un article de votre panier n’est plus en vente.';
    case 'unavailable': return e.available > 0 ? `« ${e.name} » : il n’en reste que ${e.available}.` : `« ${e.name} » vient de partir.`;
    case 'archived': return `« ${e.name} » n’est plus en vente.`;
    case 'shipping': return 'Choisissez un mode de livraison.';
    case 'empty': return 'Votre panier est vide.';
    case 'too_many': return 'Votre panier contient trop d’articles différents.';
  }
}
