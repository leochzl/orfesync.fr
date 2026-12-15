import type { Metadata } from 'next';
import { SOCIAL } from '@/social';
import { LEGAL } from '@/legal';

/** Constantes SEO et générateurs de données structurées schema.org (JSON-LD). */
export const SITE_URL = (process.env.NEXT_PUBLIC_WEB_URL ?? 'https://orfesync.fr').replace(/\/$/, '');
export const SITE_NAME = 'OrfèSync';
export const SITE_TAGLINE = 'Le logiciel d’atelier des créatrices et créateurs de bijoux';
export const SITE_DESCRIPTION = 'Matière, fontes, fabrication, prix au cours, dépôts en boutique, salons, factures et livre de police : le logiciel d’atelier des créatrices et créateurs de bijoux. 9 € par mois.';
export const abs = (p = '/') => (p.startsWith('http') ? p : p === '/' ? `${SITE_URL}/` : `${SITE_URL}${p}`);

export const ID = {
  org: `${SITE_URL}/#organization`,
  site: `${SITE_URL}/#website`,
  app: `${SITE_URL}/#software`,
  editorial: `${SITE_URL}/ressources#redaction`,
};

/**
 * Métadonnées d'une page : canonique + Open Graph complet (Next remplace l'objet openGraph du parent
 * au lieu de le fusionner, d'où ce helper). Les images OG viennent des fichiers opengraph-image.
 */
export function pageMeta({ path, title, description, type = 'website', noindex, extra }: {
  path: string; title: string; description: string; type?: 'website' | 'article'; noindex?: boolean; extra?: Partial<NonNullable<Metadata['openGraph']>>;
}): Metadata {
  const images = extra?.images ?? [{ url: '/opengraph-image', width: 1200, height: 630, alt: `${SITE_NAME} — ${SITE_TAGLINE}` }];
  return {
    title, description,
    alternates: { canonical: path },
    openGraph: { type, locale: 'fr_FR', siteName: SITE_NAME, url: path, title, description, ...extra, images } as Metadata['openGraph'],
    twitter: { card: 'summary_large_image', title, description, images },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

const organization = {
  '@type': 'Organization',
  '@id': ID.org,
  name: SITE_NAME,
  url: SITE_URL,
  logo: { '@type': 'ImageObject', url: abs('/logo-512.png'), width: 512, height: 512 },
  image: abs('/opengraph-image'),
  description: SITE_DESCRIPTION,
  legalName: LEGAL.company,
  email: LEGAL.email,
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: LEGAL.email, availableLanguage: 'French' },
  address: { '@type': 'PostalAddress', ...(LEGAL.address ? { streetAddress: LEGAL.address } : {}), addressLocality: LEGAL.city, addressCountry: 'PT' },
  ...(LEGAL.vat || LEGAL.nipc ? { vatID: LEGAL.vat || `PT${LEGAL.nipc}` } : {}),
  areaServed: { '@type': 'Country', name: 'France' },
  knowsLanguage: 'fr-FR',
  sameAs: SOCIAL.map((s) => s.url),
};

const website = {
  '@type': 'WebSite',
  '@id': ID.site,
  url: SITE_URL,
  name: SITE_NAME,
  alternateName: 'OrfèSync.fr',
  description: SITE_DESCRIPTION,
  inLanguage: 'fr-FR',
  publisher: { '@id': ID.org },
};

const software = {
  '@type': 'SoftwareApplication',
  '@id': ID.app,
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'Logiciel de gestion d’atelier de bijouterie',
  operatingSystem: 'Windows, macOS, Linux, iPadOS, iOS, Android (application web installable)',
  inLanguage: 'fr-FR',
  audience: { '@type': 'Audience', audienceType: 'Créatrices et créateurs de bijoux' },
  publisher: { '@id': ID.org },
  offers: [
    { '@type': 'Offer', name: 'Mensuel', price: '9', priceCurrency: 'EUR', url: abs('/tarifs'), category: 'subscription' },
    { '@type': 'Offer', name: 'Annuel', price: '90', priceCurrency: 'EUR', url: abs('/tarifs'), category: 'subscription' },
  ],
  featureList: ['Achat de vieux bijoux', 'Fontes et perte au feu', 'Stock de matière calculé', 'Lots de fabrication', 'Coût de revient et prix au cours', 'Étiquettes QR et inventaire', 'Dépôts en boutique et portail', 'Caisse de salon hors ligne', 'Livre de police automatique', 'Factures et chiffre d’affaires à déclarer'],
};

/** Graphe commun à tout le site (dans le layout racine). */
export const siteGraph = () => ({ '@context': 'https://schema.org', '@graph': [organization, website, software] });

export type Crumb = { name: string; path?: string };
export const breadcrumbLd = (items: Crumb[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [{ name: 'Accueil', path: '/' }, ...items].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, ...(c.path ? { item: abs(c.path) } : {}) })),
});

export const faqLd = (items: { q: string; a: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

/** Page d'outil / page produit simple. */
export const webPageLd = (path: string, name: string, description: string, type = 'WebPage') => ({
  '@context': 'https://schema.org',
  '@type': type,
  '@id': `${abs(path)}#webpage`,
  url: abs(path), name, description, inLanguage: 'fr-FR',
  isPartOf: { '@id': ID.site },
  about: { '@id': ID.app },
});

/** Sérialisation sûre dans une balise <script> (échappe « < »). */
export function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
