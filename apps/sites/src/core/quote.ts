/** Calcul serveur d'un panier (prix, livraison, disponibilité) : le navigateur n'envoie que des déclinaisons et des quantités. */
import 'server-only';
import { cartErrorMessage, cartTotals, normalizeCart, shippingOptions, type CartLine } from '@orfesync/site-kit';
import { loadAvailability, type LoadedSite } from './site';

export function parseLines(x: unknown): CartLine[] {
  if (!Array.isArray(x)) return [];
  return normalizeCart(x.slice(0, 60).filter((l): l is CartLine => !!l && typeof l === 'object' && typeof (l as CartLine).variantId === 'string' && (l as CartLine).variantId.length <= 100));
}

export const parseCountry = (x: unknown, site: LoadedSite) => (typeof x === 'string' && /^[A-Z]{2}$/.test(x) && site.settings.countries.includes(x) ? x : site.settings.countries[0] ?? 'FR');
export const parseMethod = (x: unknown) => (typeof x === 'string' && /^[a-z0-9-]{1,40}$/.test(x) ? x : undefined);

export async function quoteCart(site: LoadedSite, input: { lines: CartLine[]; methodId?: string; country: string }) {
  const avail = await loadAvailability(site);
  const totals = cartTotals({ catalog: site.catalog, settings: site.settings, lines: input.lines, avail, methodId: input.methodId, country: input.country });
  const options = shippingOptions(site.settings, totals.subtotalCents, input.country);
  const ids = new Set(input.lines.map((l) => l.variantId));
  const availOut: Record<string, number> = {};
  for (const id of ids) if (avail.has(id)) availOut[id] = avail.get(id)!;
  const links: Record<string, string> = {};
  for (const l of totals.lines) {
    const slug = site.catalog.products.find((p) => p.id === l.productId)?.slug;
    if (slug) links[l.productId] = `/shop/p/${slug}`;
  }
  // « Panier vide » n'est pas une erreur à montrer quand le navigateur n'a rien envoyé.
  const messages = [...new Set(totals.errors.filter((e) => e.kind !== 'empty' || input.lines.length).map(cartErrorMessage))];
  return { totals, options, avail: availOut, links, messages };
}
