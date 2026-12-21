/**
 * Valeurs par défaut, contrôle des documents publiés (le serveur ne garde que ce qui passe ici) et conditions de
 * mise en ligne (docs/17_SITE_BOUTIQUE.md §4.7).
 */
import { missingLegal, type LegalField } from './legal';
import type { Edition, SiteCatalog, SiteContent, SiteImage, SiteSettings } from './types';

export const DEFAULT_HOST = { name: 'Cloudflare, Inc.', address: '101 Townsend St, San Francisco, CA 94107, États-Unis' };

export function defaultContent(name: string): SiteContent {
  return {
    version: 1,
    brand: { name },
    home: { hero: { title: name, images: [] } },
    about: { title: 'À propos', text: '', images: [] },
    contact: { title: 'Contact', showForm: true },
    social: {},
    seo: {},
  };
}

export function defaultSettings(): SiteSettings {
  return {
    currency: 'EUR',
    countries: ['FR'],
    shipping: {
      methods: [
        { id: 'lettre-suivie', label: 'Lettre suivie', priceCents: 400, delay: '2 à 4 jours ouvrés', maxSubtotalCents: 15000 },
        { id: 'colissimo-signature', label: 'Colissimo avec signature', priceCents: 1100, delay: '2 à 3 jours ouvrés' },
        { id: 'retrait', label: 'Retrait à l’atelier (sur rendez-vous)', priceCents: 0, pickup: true },
      ],
    },
    legal: { vatFranchise: true, withdrawalDays: 14 },
    host: DEFAULT_HOST,
  };
}

// ---------------------------------------------------------------- Contrôle
export const LIMITS = { contentBytes: 400_000, catalogBytes: 1_500_000, products: 1000, variants: 50, images: 12, text: 20_000, short: 300 } as const;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown, max: number = LIMITS.short): string | undefined => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined);
const int = (x: unknown, min = 0, max = 10_000_000_00): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : undefined);

/** Adresse d'image acceptée : https (ou chemin absolu du site), pas de data: ni javascript:. */
export function safeUrl(x: unknown): string | undefined {
  const s = str(x, 2000);
  if (!s) return undefined;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|[a-z0-9-]+\.localhost|127\.0\.0\.1)$/.test(u.hostname)) ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function image(x: unknown): SiteImage | undefined {
  if (!isObj(x)) return undefined;
  const url = safeUrl(x.url);
  if (!url) return undefined;
  const w = int(x.w, 1, 20000);
  const h = int(x.h, 1, 20000);
  const alt = str(x.alt);
  return { url, ...(alt ? { alt } : {}), ...(w && h ? { w, h } : {}) };
}
const images = (x: unknown, max: number = LIMITS.images) => (Array.isArray(x) ? x.map(image).filter((i): i is SiteImage => !!i).slice(0, max) : []);
const link = (x: unknown) => {
  if (!isObj(x)) return undefined;
  const label = str(x.label, 80);
  const href = str(x.href, 500);
  return label && href && (href.startsWith('/') || /^https:\/\//.test(href) || href.startsWith('mailto:')) ? { label, href } : undefined;
};
const color = (x: unknown) => (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : undefined);
const font = (x: unknown) => {
  if (!isObj(x)) return undefined;
  const family = str(x.family, 80);
  if (!family || !/^[\w\s-]+$/.test(family)) return undefined;
  const files = Array.isArray(x.files)
    ? x.files.flatMap((f) => {
      if (!isObj(f)) return [];
      const url = safeUrl(f.url);
      return url ? [{ url, ...(int(f.weight, 100, 900) ? { weight: int(f.weight, 100, 900) } : {}), ...(f.style === 'italic' ? { style: 'italic' as const } : {}) }] : [];
    }).slice(0, 8)
    : undefined;
  return { family, ...(files?.length ? { files } : {}) };
};
const clean = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Document du site reçu de l'app → version propre (champs inconnus retirés, longueurs bornées). */
/** Pied de page : mention libre et crédits (rôle, nom, lien http(s) facultatif). */
function footer(x: unknown): Pick<SiteContent, 'footer'> {
  if (!isObj(x)) return {};
  const text = str(x.text, 400);
  const credits = (Array.isArray(x.credits) ? x.credits : []).flatMap((k) => {
    if (!isObj(k)) return [];
    const label = str(k.label, 60);
    const name = str(k.name, 80);
    const href = safeUrl(k.href);
    return label && name ? [{ label, name, ...(href && /^https?:/.test(href) ? { href } : {}) }] : [];
  }).slice(0, 3);
  if (!text && !credits.length) return {};
  return { footer: { ...(text ? { text } : {}), ...(credits.length ? { credits } : {}) } };
}

export function sanitizeContent(x: unknown, fallbackName = 'Mon atelier'): SiteContent {
  const c = isObj(x) ? x : {};
  const brand = isObj(c.brand) ? c.brand : {};
  const home = isObj(c.home) ? c.home : {};
  const hero = isObj(home.hero) ? home.hero : {};
  const intro = isObj(home.intro) ? home.intro : undefined;
  const featured = isObj(home.featured) ? home.featured : undefined;
  const about = isObj(c.about) ? c.about : {};
  const contact = isObj(c.contact) ? c.contact : {};
  const social = isObj(c.social) ? c.social : {};
  const seo = isObj(c.seo) ? c.seo : {};
  const fonts = isObj(brand.fonts) ? brand.fonts : undefined;
  const quote = isObj(home.quote) ? home.quote : undefined;
  return {
    version: 1,
    brand: clean({
      name: str(brand.name, 120) ?? fallbackName,
      tagline: str(brand.tagline),
      logo: image(brand.logo),
      logoOnDark: image(brand.logoOnDark),
      mark: image(brand.mark),
      favicon: image(brand.favicon),
      accent: color(brand.accent),
      fonts: fonts ? clean({ heading: font(fonts.heading), body: font(fonts.body), ui: font(fonts.ui) }) : undefined,
    }),
    ...(str(c.announcement, 200) ? { announcement: str(c.announcement, 200) } : {}),
    home: clean({
      hero: clean({ title: str(hero.title, 200), subtitle: str(hero.subtitle, 400), images: images(hero.images, 6), cta: link(hero.cta), lettering: image(hero.lettering) }),
      intro: intro && str(intro.text, LIMITS.text) ? clean({ title: str(intro.title, 200), text: str(intro.text, LIMITS.text)!, image: image(intro.image) }) : undefined,
      featured: featured ? clean({ title: str(featured.title, 200), collection: str(featured.collection, 80) }) : undefined,
      values: Array.isArray(home.values)
        ? home.values.flatMap((v) => (isObj(v) && str(v.title, 120) ? [clean({ title: str(v.title, 120)!, text: str(v.text, 600), image: image(v.image) })] : [])).slice(0, 6)
        : undefined,
      quote: quote && str(quote.text, 600) ? clean({ text: str(quote.text, 600)!, author: str(quote.author, 120), lettering: image(quote.lettering), image: image(quote.image) }) : undefined,
    }),
    about: clean({ title: str(about.title, 200) ?? 'À propos', lead: str(about.lead, 600), text: str(about.text, LIMITS.text) ?? '', images: images(about.images) }),
    contact: clean({
      title: str(contact.title, 200) ?? 'Contact', text: str(contact.text, 4000), name: str(contact.name, 120), email: str(contact.email, 200),
      phone: str(contact.phone, 40), address: str(contact.address, 300), showForm: contact.showForm !== false, image: image(contact.image),
    }),
    social: clean({ instagram: safeUrl(social.instagram), facebook: safeUrl(social.facebook), tiktok: safeUrl(social.tiktok), pinterest: safeUrl(social.pinterest) }),
    ...footer(c.footer),
    seo: clean({ title: str(seo.title, 120), description: str(seo.description, 300), image: image(seo.image) }),
  };
}

/** Catalogue reçu de l'app → version propre. */
export function sanitizeCatalog(x: unknown, source: SiteCatalog['source'] = 'app'): SiteCatalog {
  const c = isObj(x) ? x : {};
  const slugOk = (s: unknown) => (typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,119}$/.test(s) ? s : undefined);
  const categories = (Array.isArray(c.categories) ? c.categories : []).flatMap((k) => (isObj(k) && slugOk(k.slug) && str(k.label, 80) ? [{ slug: slugOk(k.slug)!, label: str(k.label, 80)! }] : [])).slice(0, 100);
  const collections = (Array.isArray(c.collections) ? c.collections : []).flatMap((k) =>
    isObj(k) && slugOk(k.slug) && str(k.name, 120) ? [clean({ slug: slugOk(k.slug)!, name: str(k.name, 120)!, description: str(k.description, 4000), image: image(k.image), archived: k.archived === true ? true : undefined })] : []).slice(0, 200);
  const seen = new Set<string>();
  const products = (Array.isArray(c.products) ? c.products : []).flatMap((p) => {
    if (!isObj(p)) return [];
    const id = str(p.id, 100);
    const slug = slugOk(p.slug);
    const name = str(p.name, 200);
    if (!id || !slug || !name || seen.has(slug)) return [];
    seen.add(slug);
    const variants = (Array.isArray(p.variants) ? p.variants : []).flatMap((v) => {
      if (!isObj(v) || !str(v.id, 100)) return [];
      const priceCents = int(v.priceCents, 0, 10_000_000);
      if (priceCents === undefined) return [];
      return [clean({ id: str(v.id, 100)!, label: str(v.label, 120) ?? '', size: str(v.size, 40), priceCents, available: int(v.available, 0, 9999) ?? 0, sku: str(v.sku, 60) })];
    }).slice(0, LIMITS.variants);
    if (!variants.length) return [];
    const edition: Edition | undefined = p.edition === 'unique' || p.edition === 'series' || p.edition === 'made_to_order' ? p.edition : undefined;
    return [clean({
      id, slug, name,
      category: slugOk(p.category), collection: slugOk(p.collection),
      description: str(p.description, LIMITS.text), images: images(p.images),
      material: str(p.material, 120), weightMg: int(p.weightMg, 0, 10_000_000), edition, editionSize: int(p.editionSize, 1, 10000),
      sort: int(p.sort, -1_000_000, 1_000_000), addedAt: str(p.addedAt, 40), variants,
    })];
  }).slice(0, LIMITS.products);
  return { version: 1, publishedAt: new Date().toISOString(), source, categories, collections, products };
}

/** Réglages reçus de l'app → version propre. */
export function sanitizeSettings(x: unknown): SiteSettings {
  const d = defaultSettings();
  const s = isObj(x) ? x : {};
  const ship = isObj(s.shipping) ? s.shipping : {};
  const legal = isObj(s.legal) ? s.legal : {};
  const countries = Array.isArray(s.countries) ? s.countries.filter((k): k is string => typeof k === 'string' && /^[A-Z]{2}$/.test(k)).slice(0, 60) : d.countries;
  const methods = Array.isArray(ship.methods)
    ? ship.methods.flatMap((m) => {
      if (!isObj(m)) return [];
      const id = typeof m.id === 'string' && /^[a-z0-9-]{1,40}$/.test(m.id) ? m.id : undefined;
      const label = str(m.label, 100);
      const priceCents = int(m.priceCents, 0, 100_000);
      if (!id || !label || priceCents === undefined) return [];
      return [clean({
        id, label, priceCents, delay: str(m.delay, 100),
        countries: Array.isArray(m.countries) ? m.countries.filter((k): k is string => typeof k === 'string' && /^[A-Z]{2}$/.test(k)) : undefined,
        minSubtotalCents: int(m.minSubtotalCents, 0), maxSubtotalCents: int(m.maxSubtotalCents, 0), pickup: m.pickup === true ? true : undefined,
      })];
    }).slice(0, 12)
    : d.shipping.methods;
  const mediator = isObj(legal.mediator) && str(legal.mediator.name, 200) ? clean({ name: str(legal.mediator.name, 200)!, url: safeUrl(legal.mediator.url) }) : undefined;
  const status = ['micro', 'ei', 'societe', 'autre'].includes(legal.status as string) ? (legal.status as SiteSettings['legal']['status']) : undefined;
  return {
    currency: 'EUR',
    countries: countries.length ? countries : ['FR'],
    shipping: clean({ methods, freeFromCents: int(ship.freeFromCents, 0, 10_000_000) }),
    legal: clean({
      businessName: str(legal.businessName, 200), tradeName: str(legal.tradeName, 200), status, legalForm: str(legal.legalForm, 60), capital: str(legal.capital, 60),
      siret: str(legal.siret, 20), registry: str(legal.registry, 120), vatFranchise: legal.vatFranchise !== false, vatNumber: str(legal.vatNumber, 30),
      address: str(legal.address, 300), email: str(legal.email, 200), phone: str(legal.phone, 40), director: str(legal.director, 120), mediator,
      withdrawalDays: int(legal.withdrawalDays, 14, 365) ?? 14,
    }),
    ...(str(s.notifyEmail, 200) ? { notifyEmail: str(s.notifyEmail, 200) } : {}),
    host: isObj(s.host) && str(s.host.name) && str(s.host.address) ? { name: str(s.host.name)!, address: str(s.host.address)! } : d.host,
  };
}

// ---------------------------------------------------------------- Mise en ligne
export type GoLiveBlocker = { kind: 'stripe' } | { kind: 'legal'; fields: LegalField[] } | { kind: 'catalog' } | { kind: 'shipping' };

export function goLiveBlockers(input: { chargesEnabled: boolean; settings: SiteSettings; catalog: SiteCatalog | null }): GoLiveBlocker[] {
  const out: GoLiveBlocker[] = [];
  if (!input.chargesEnabled) out.push({ kind: 'stripe' });
  const fields = missingLegal(input.settings.legal);
  if (fields.length) out.push({ kind: 'legal', fields });
  if (!input.catalog || input.catalog.source !== 'app' || !input.catalog.products.length) out.push({ kind: 'catalog' });
  if (!input.settings.shipping.methods.length) out.push({ kind: 'shipping' });
  return out;
}

export function blockerMessage(b: GoLiveBlocker): string {
  switch (b.kind) {
    case 'stripe': return 'Connectez Stripe et terminez son activation pour recevoir les paiements.';
    case 'legal': return 'Complétez vos informations légales.';
    case 'catalog': return 'Publiez votre catalogue depuis OrfèSync (au moins un modèle « En ligne »).';
    case 'shipping': return 'Ajoutez au moins un mode de livraison.';
  }
}
