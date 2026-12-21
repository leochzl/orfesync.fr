/**
 * Reprise d'un site Squarespace existant (docs/17_SITE_BOUTIQUE.md §4.2 et §11) : textes et images des pages,
 * catalogue public (`/shop?format=json`). Fonctions pures : le réseau est fait par l'appelant.
 */
import { slugify } from './slug';
import { decodeEntities, htmlToText } from './text';
import type { SiteCatalog, SiteCategory, SiteCollection, SiteContent, SiteImage, SiteProduct } from './types';

// ---------------------------------------------------------------- Pages
export interface ExtractedPage {
  /** Texte riche (paragraphes). */
  text: string;
  /** Images de la page, dans l'ordre, sans doublon (adresses CDN Squarespace). */
  images: SiteImage[];
}

const absolute = (u: string) => (u.startsWith('//') ? `https:${u}` : u);
const cleanCdn = (u: string) => absolute(decodeEntities(u)).replace(/\?.*$/, '');

/** Images du CDN Squarespace d'un fragment HTML (attributs src, data-src, data-image). */
/** Texte alternatif qui n'est qu'un nom de fichier (« DSC_0125_2.JPG », « IMG_1310 ») : sans valeur, écarté. */
export const isFileNameAlt = (alt: string) => /\.(jpe?g|png|webp|gif|heic|tiff?)$/i.test(alt.trim()) || /^(img|dsc[fn]?|p|pxl|photo|image|screenshot)[\s_-]?\d[\w-]*$/i.test(alt.trim());

export function extractImages(html: string): SiteImage[] {
  const seen = new Set<string>();
  const out: SiteImage[] = [];
  const re = /<img\b[^>]*>/gi;
  for (const tag of html.match(re) ?? []) {
    const src = /(?:data-src|data-image|src)="((?:https?:)?\/\/images\.squarespace-cdn\.com[^"]+)"/i.exec(tag)?.[1];
    if (!src) continue;
    const url = cleanCdn(src);
    if (seen.has(url)) continue;
    seen.add(url);
    const rawAlt = /\balt="([^"]*)"/i.exec(tag)?.[1];
    const alt = rawAlt && !isFileNameAlt(decodeEntities(rawAlt)) ? rawAlt : undefined;
    const dims = /data-image-dimensions="(\d+)x(\d+)"/i.exec(tag);
    out.push({ url, ...(alt ? { alt: decodeEntities(alt) } : {}), ...(dims ? { w: Number(dims[1]), h: Number(dims[2]) } : {}) });
  }
  return out;
}

/** Contenu principal d'une page Squarespace (HTML complet) : texte et images, sans en-tête ni pied de page. */
export function extractPage(html: string): ExtractedPage {
  const main = /<main\b[\s\S]*?<\/main>/i.exec(html)?.[0] ?? /<article\b[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html;
  const body = main.replace(/<(script|style|noscript|svg|form|button)[\s\S]*?<\/\1>/gi, '');
  return { text: htmlToText(body), images: extractImages(body) };
}

export interface SquarespaceBasics {
  title?: string;
  logo?: SiteImage;
  description?: string;
  instagram?: string;
}

/** Réglages du site lus dans `?format=json` d'une page. */
export function extractBasics(json: unknown): SquarespaceBasics {
  const w = (json as { website?: Record<string, unknown> })?.website ?? {};
  const logo = typeof w.logoImageUrl === 'string' ? { url: cleanCdn(w.logoImageUrl) } : undefined;
  const social = (w.socialAccounts as { serviceName?: string; profileUrl?: string }[] | undefined) ?? [];
  const insta = social.find((s) => /instagram/i.test(s.serviceName ?? '') || /instagram\.com/.test(s.profileUrl ?? ''))?.profileUrl;
  return {
    title: typeof w.siteTitle === 'string' ? w.siteTitle : undefined,
    logo,
    description: typeof w.siteDescription === 'string' && w.siteDescription ? htmlToText(w.siteDescription) : undefined,
    instagram: insta,
  };
}

/** Lien Instagram trouvé dans le HTML d'une page (pied de page, page contact). */
export function findInstagram(html: string): string | undefined {
  const m = /https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)\/?/i.exec(html);
  return m ? `https://www.instagram.com/${m[1]}/` : undefined;
}

export function findEmail(text: string): string | undefined {
  return /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(text)?.[0];
}

export function findPhone(text: string): string | undefined {
  return /(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/.exec(text)?.[0];
}

// ---------------------------------------------------------------- Catalogue
interface SqVariant {
  id?: string;
  sku?: string;
  price?: number;
  salePrice?: number;
  onSale?: boolean;
  unlimited?: boolean;
  qtyInStock?: number;
  attributes?: Record<string, string>;
}
interface SqItem {
  id?: string;
  title?: string;
  urlId?: string;
  excerpt?: string;
  body?: string | null;
  assetUrl?: string;
  originalSize?: string;
  addedOn?: number;
  displayIndex?: number;
  categoryIds?: string[];
  items?: { assetUrl?: string; originalSize?: string; title?: string }[];
  structuredContent?: { variants?: SqVariant[] };
}
interface SqCategory {
  id: string;
  shortSlug?: string;
  displayName?: string;
  children?: SqCategory[];
}
export interface SqShopPage {
  items?: SqItem[];
  nestedCategories?: { categories?: SqCategory[] };
}

const dims = (s?: string) => {
  const m = /^(\d+)x(\d+)$/.exec(s ?? '');
  return m ? { w: Number(m[1]), h: Number(m[2]) } : {};
};

/** Nom de collection lu dans un titre : le texte entre guillemets (« Bague Lune "Solstice" Été 2024 » → « Solstice »). */
export function collectionFromTitle(title: string): string | undefined {
  const m = /["“«]\s*([^"”»]{2,60}?)\s*["”»]/.exec(title);
  if (!m) return undefined;
  return m[1]!
    .replace(/^collection\s+/i, '')
    .replace(/(^|\s)0(?=[a-zà-ÿ]{2,})/g, '$1O') // « 17 0ctobre » : zéro tapé pour un O
    .replace(/\s+\d{1,2}$/, '') // « Panda Young 04 » : numéro de pièce dans la collection
    .trim();
}

/** Libellé de déclinaison : valeurs des options (« 52 », « 46 cm / Argent »). */
const variantLabel = (v: SqVariant) => Object.values(v.attributes ?? {}).filter(Boolean).join(' / ');

/**
 * Catalogue publié à partir du catalogue public Squarespace : produits, déclinaisons (prix, stock), catégories,
 * collections déduites des titres (épuisée = archivée), images. Mêmes adresses que la boutique (`urlId`).
 */
export function catalogFromSquarespace(pages: SqShopPage[], publishedAt = new Date().toISOString()): SiteCatalog {
  const catById = new Map<string, SiteCategory>();
  const walk = (cs: SqCategory[] | undefined) => {
    for (const c of cs ?? []) {
      if (c.id && c.displayName) catById.set(c.id, { slug: c.shortSlug || slugify(c.displayName), label: c.displayName });
      walk(c.children);
    }
  };
  for (const p of pages) walk(p.nestedCategories?.categories);

  const products: SiteProduct[] = [];
  const collections = new Map<string, SiteCollection & { anyAvailable: boolean }>();
  const seenSlugs = new Set<string>();
  const items = pages.flatMap((p) => p.items ?? []);
  items.forEach((it, i) => {
    const variants = it.structuredContent?.variants ?? [];
    if (!it.title || !variants.length) return;
    let slug = it.urlId || slugify(it.title);
    while (seenSlugs.has(slug)) slug = `${slug}-${i}`;
    seenSlugs.add(slug);
    const images: SiteImage[] = [];
    const seen = new Set<string>();
    for (const im of [...(it.items ?? []), { assetUrl: it.assetUrl, originalSize: it.originalSize }]) {
      if (!im.assetUrl) continue;
      const url = cleanCdn(im.assetUrl);
      if (seen.has(url)) continue;
      seen.add(url);
      images.push({ url, alt: it.title, ...dims(im.originalSize) });
    }
    const collName = collectionFromTitle(it.title);
    const collSlug = collName ? slugify(collName) : undefined;
    const vs = variants.map((v, j) => ({
      id: v.id ?? `${it.id ?? slug}-${j}`,
      label: variantLabel(v),
      ...(v.attributes && Object.keys(v.attributes).some((k) => /taille|size/i.test(k)) ? { size: Object.entries(v.attributes).find(([k]) => /taille|size/i.test(k))![1] } : {}),
      priceCents: Math.round(v.onSale && v.salePrice ? v.salePrice : v.price ?? 0),
      available: v.unlimited ? 99 : Math.max(0, v.qtyInStock ?? 0),
      ...(v.sku ? { sku: v.sku } : {}),
    }));
    const anyAvailable = vs.some((v) => v.available > 0);
    if (collSlug && collName) {
      const c = collections.get(collSlug) ?? { slug: collSlug, name: collName, anyAvailable: false };
      c.anyAvailable ||= anyAvailable;
      if (!c.image && images[0]) c.image = images[0];
      collections.set(collSlug, c);
    }
    const text = htmlToText(it.body || it.excerpt || '');
    const category = it.categoryIds?.map((id) => catById.get(id)?.slug).find(Boolean);
    products.push({
      id: it.id ?? slug,
      slug,
      name: it.title.replace(/\s+/g, ' ').trim(),
      ...(category ? { category } : {}),
      ...(collSlug ? { collection: collSlug } : {}),
      ...(text ? { description: text } : {}),
      images,
      sort: it.displayIndex ?? i,
      ...(it.addedOn ? { addedAt: new Date(it.addedOn).toISOString() } : {}),
      ...(/existe en (deux|trois|quatre|\d+) exemplaires/i.test(text) ? { edition: 'series' as const } : /pi[eè]ce unique/i.test(text) ? { edition: 'unique' as const } : {}),
      variants: vs,
    });
  });

  const usedCats = new Set(products.map((p) => p.category).filter(Boolean));
  return {
    version: 1,
    publishedAt,
    source: 'import',
    categories: [...catById.values()].filter((c) => usedCats.has(c.slug)),
    collections: [...collections.values()].map(({ anyAvailable, ...c }) => ({ ...c, ...(anyAvailable ? {} : { archived: true }) })),
    products,
  };
}

// ---------------------------------------------------------------- Contenu du site
export interface SquarespacePages {
  /** HTML complet des pages (accueil obligatoire). */
  home: string;
  about?: string;
  contact?: string;
  /** `?format=json` de l'accueil (titre, logo). */
  homeJson?: unknown;
}

const fileName = (i: SiteImage) => decodeURIComponent(i.url.split('/').pop() ?? '');
/** Image de fond de bloc (« fond texte accueil… ») : décor vide, jamais une photo à montrer. */
const isBackdrop = (i: SiteImage) => /(^|[\s_+-])(fond|background|bg)([\s_+-]|$)/i.test(fileName(i).replace(/\+/g, ' '));
const isPhoto = (i: SiteImage) => /\.(jpe?g|webp)$/i.test(i.url) && !isBackdrop(i);
const BRAND_RE = /logo|poin|monogram|signe|sceau|stamp|favicon|icon/i;
/** Lettrage : PNG de la page d'accueil qui n'est ni logo ni poinçon (texte manuscrit détouré). */
const isLettering = (i: SiteImage) => /\.png$/i.test(i.url) && !BRAND_RE.test(fileName(i)) && !isBackdrop(i);

/**
 * À propos : un paragraphe seul avant le premier intertitre est un chapô (mis en avant en tête de page).
 */
export function aboutParts(text: string): { lead?: string; text: string } {
  const parts = text.split(/\n{2,}/);
  const first = parts[0]?.trim() ?? '';
  if (parts.length > 1 && first && !first.startsWith('#') && !first.includes('\n') && /^##\s/.test(parts[1]!.trim())) {
    return { lead: first, text: parts.slice(1).join('\n\n') };
  }
  return { text };
}

/**
 * Contenu d'un site OrfèSync à partir d'un site Squarespace : nom, logo (blanc → logo sur fond sombre), poinçon,
 * récit d'accueil, photos du héros, à propos, coordonnées, Instagram. Tout reste modifiable ensuite.
 */
export function contentFromSquarespace(p: SquarespacePages): SiteContent {
  const basics = extractBasics(p.homeJson);
  const home = extractPage(p.home);
  const about = p.about ? extractPage(p.about) : undefined;
  const contact = p.contact ? extractPage(p.contact) : undefined;
  const allText = [home.text, about?.text, contact?.text].filter(Boolean).join('\n');
  const name = basics.title?.trim() || 'Mon atelier';
  const logoIsLight = basics.logo && /blanc|white|light|inverse/i.test(fileName(basics.logo));
  const markImg = [...(contact?.images ?? []), ...home.images].find((i) => /poin|monogram|signe|sceau|stamp/i.test(fileName(i)));
  const heroImages = [...new Map([...home.images.filter(isPhoto), ...(about?.images.filter(isPhoto) ?? [])].map((i) => [i.url, i])).values()].slice(0, 5);
  const instagram = basics.instagram ?? findInstagram([p.home, p.about, p.contact].filter(Boolean).join(' '));
  const email = findEmail(contact?.text ?? '') ?? findEmail(allText);
  const phone = findPhone(contact?.text ?? '');
  const lettering = home.images.find(isLettering);
  const contactName = contact?.text.split(/\+?\d[\d\s.]{8,}|@|\n/)[0]?.replace(/^##\s*/, '').trim();
  return {
    version: 1,
    brand: {
      name,
      ...(basics.logo ? (logoIsLight ? { logoOnDark: { ...basics.logo, alt: name } } : { logo: { ...basics.logo, alt: name } }) : {}),
      ...(markImg ? { mark: { ...markImg, alt: name } } : {}),
    },
    home: {
      hero: { title: name, images: heroImages, ...(lettering ? { lettering: { ...lettering, alt: lettering.alt || basics.description || name } } : {}) },
      ...(home.text ? { intro: { text: home.text, ...(heroImages[1] ? { image: heroImages[1] } : {}) } } : {}),
    },
    about: { title: 'À propos', ...aboutParts(about?.text ?? ''), images: about?.images.filter(isPhoto) ?? [] },
    contact: {
      title: 'Contact',
      showForm: true,
      ...(contactName && contactName.length < 60 ? { name: contactName } : {}),
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
    },
    social: instagram ? { instagram } : {},
    seo: basics.description ? { description: basics.description.slice(0, 300) } : {},
  };
}
