/**
 * Données factices pour vérifier l'affichage sans base : atelier FICTIF « Atelier des Lices ».
 * Servies seulement en développement avec `SITES_FIXTURE=1` (jamais en production).
 * Photos : CC0 (`public/_static/fixture/CREDITS.md`).
 *
 * Le sous-domaine choisit le cas à tester :
 * - `brouillon.localhost:6303` → site en préparation (aperçu : `?apercu=apercu-atelier-des-lices`) ;
 * - `pause.localhost:6303` → boutique fermée temporairement ;
 * - `redirige.localhost:6303` → domaine principal personnalisé (redirection) ;
 * - `inconnu.localhost:6303` → site introuvable ;
 * - tout autre sous-domaine → site en ligne.
 */
import { defaultSettings, type SiteCatalog, type SiteContent, type SiteImage, type SiteProduct, type SiteSettings } from '@orfesync/site-kit';

const img = (name: string, alt: string): SiteImage => ({ url: `/_static/fixture/${name}.webp`, alt, w: 1000, h: 1000 });

export const FIXTURE_PREVIEW_TOKEN = 'apercu-atelier-des-lices';

export const fixtureContent: SiteContent = {
  version: 1,
  brand: { name: 'Atelier des Lices', tagline: 'Bijoux d’argent refondu, Rennes' },
  announcement: 'Livraison offerte dès 80 € · Chaque pièce est faite à la main à l’atelier',
  home: {
    hero: {
      title: 'Le métal a déjà vécu',
      subtitle: 'Bijoux façonnés à la main à partir d’argent de réemploi, au marché des Lices.',
      images: [img('lune-2', 'Bracelet porté au poignet'), img('lagon-1', 'Collier superposé'), img('envol-1', 'Pendentif oiseau')],
      cta: { label: 'Découvrir la boutique', href: '/shop' },
    },
    intro: {
      title: 'Une seconde vie pour l’argent',
      text: 'Tout commence par un tiroir. Des couverts dépareillés, une gourmette d’enfant, une bague cassée qu’on n’ose plus porter. À l’atelier, ces objets sont triés, fondus, laminés, puis repris au marteau.\n\nRien n’est moulé à la chaîne : chaque bijou garde la trace de la main qui l’a formé. Les surfaces restent vivantes, un peu brutes, comme la ville.\n\n> L’argent ne s’use pas : il change seulement de forme.',
      image: img('maillon-1', 'Chaîne et anneau en argent'),
    },
    featured: { title: 'Collection Lagune', collection: 'lagune' },
    values: [
      { title: 'Réemploi', text: 'Argent refondu à partir de bijoux et d’objets anciens.' },
      { title: 'Fait main', text: 'Scié, limé, poli à l’atelier, une pièce après l’autre.' },
      { title: 'Petites séries', text: 'Des pièces uniques et des séries de quelques exemplaires.' },
    ],
    quote: { text: 'On ne fabrique pas un bijou, on lui laisse le temps d’arriver.', author: 'Atelier des Lices' },
  },
  about: {
    title: 'L’atelier',
    lead: 'Un établi, une fenêtre sur le marché, et des kilos d’argent qui attendent leur tour.',
    text: '## D’où vient l’atelier ?\n\nL’atelier est né en 2019 dans une ancienne mercerie, à deux pas de la place des Lices. Au départ, il n’y avait qu’un chalumeau et une boîte de cuillères chinées.\n\nAujourd’hui encore, tout se fait sur place : la fonte, le laminage, la mise en forme et le polissage.\n\n## Pourquoi le réemploi ?\n\nExtraire un gramme d’argent coûte cher à la terre. Il en dort des tonnes dans nos tiroirs. Refondre, c’est garder la matière et lui donner une autre histoire.\n\n> Chaque bijou porte un poinçon : la petite marque de l’atelier, frappée à la main.\n\n## Et demain ?\n\n- Des ateliers d’initiation le samedi\n- Une collection pensée avec les familles qui confient leur argenterie\n- Toujours plus de pièces uniques',
    images: [img('lune-1', 'Bracelet à breloque lune'), img('triple-lien-1', 'Joncs superposés'), img('etoile-2', 'Bracelet à breloque soleil')],
  },
  contact: {
    title: 'Contact',
    text: 'Une question sur une pièce, une commande sur mesure, de l’argenterie à confier ? Écrivez-nous, nous répondons sous deux jours ouvrés.',
    name: 'Atelier des Lices',
    email: 'bonjour@atelier-des-lices.example',
    address: '12 rue fictive, 35000 Rennes',
    showForm: true,
  },
  social: { instagram: 'https://www.instagram.com/' },
  footer: { text: 'Photographies : domaine public (CC0). Atelier fictif de démonstration.' },
  seo: { title: 'Atelier des Lices — bijoux d’argent de réemploi', description: 'Bijoux faits main à Rennes à partir d’argent refondu : bagues, colliers, bracelets, pièces uniques.' },
};

const p = (x: Omit<SiteProduct, 'variants'> & { variants?: SiteProduct['variants']; price?: number; stock?: number }): SiteProduct => {
  const { price, stock, variants, ...rest } = x;
  return { ...rest, variants: variants ?? [{ id: `${x.id}-v`, label: '', priceCents: price ?? 6000, available: stock ?? 1 }] };
};

export const fixtureCatalog: SiteCatalog = {
  version: 1,
  publishedAt: '2026-12-15T10:00:00.000Z',
  source: 'app',
  categories: [
    { slug: 'bagues', label: 'Bagues' },
    { slug: 'colliers', label: 'Colliers' },
    { slug: 'bracelets', label: 'Bracelets' },
    { slug: 'boucles-d-oreilles', label: 'Boucles d’oreilles' },
  ],
  collections: [
    { slug: 'lagune', name: 'Lagune', description: 'Des lignes d’eau, des reflets turquoise : une collection d’été restée dans l’hiver.', image: img('lagon-2', 'Collier Lagune') },
    { slug: 'eclats', name: 'Éclats', description: 'Des anneaux martelés, irréguliers, à porter seuls ou empilés.' },
    { slug: 'hiver-2024', name: 'Hiver 2024', description: 'Notre première collection, aujourd’hui épuisée.', image: img('dentelle-noir', 'Collier ras de cou'), archived: true },
  ],
  products: [
    p({ id: 'm1', slug: 'bague-eclat', name: 'Bague Éclat', category: 'bagues', collection: 'eclats', images: [img('eclat-1', 'Bague Éclat'), img('lien-d-or-2', 'Bague Éclat portée')], material: 'Argent 925 de réemploi', weightMg: 4200, edition: 'series', editionSize: 12, sort: 1, addedAt: '2026-12-01',
      description: 'Un anneau martelé à la main, légèrement irrégulier.\n\n## Entretien\n\nUn chiffon doux suffit. L’argent fonce avec le temps : c’est sa patine.',
      variants: [
        { id: 'm1-52', label: 'Taille 52', size: '52', priceCents: 6500, available: 2 },
        { id: 'm1-54', label: 'Taille 54', size: '54', priceCents: 6500, available: 0 },
        { id: 'm1-56', label: 'Taille 56', size: '56', priceCents: 6500, available: 1 },
        { id: 'm1-58', label: 'Taille 58', size: '58', priceCents: 7000, available: 3 },
      ] }),
    p({ id: 'm2', slug: 'collier-lagune', name: 'Collier Lagune', category: 'colliers', collection: 'lagune', images: [img('lagon-1', 'Collier Lagune'), img('lagon-2', 'Collier Lagune, détail')], material: 'Argent 925 de réemploi, turquoise', weightMg: 6800, edition: 'unique', sort: 2, price: 14500, stock: 1, addedAt: '2026-12-10',
      description: 'Trois rangs de chaînes forgées et une turquoise chinée.\n\nPièce unique : elle ne sera pas refaite à l’identique.' }),
    p({ id: 'm3', slug: 'pendentif-envol', name: 'Pendentif Envol', category: 'colliers', collection: 'lagune', images: [img('envol-1', 'Pendentif Envol'), img('envol-2', 'Pendentif Envol, détail')], material: 'Argent 925 de réemploi', weightMg: 3100, edition: 'series', editionSize: 20, sort: 3, price: 8900, stock: 4 }),
    p({ id: 'm4', slug: 'bracelet-lune', name: 'Bracelet Lune', category: 'bracelets', images: [img('lune-1', 'Bracelet Lune'), img('lune-2', 'Bracelet Lune porté')], material: 'Argent 925 de réemploi', weightMg: 2900, edition: 'series', editionSize: 30, sort: 4, price: 5500, stock: 6 }),
    p({ id: 'm5', slug: 'bracelet-soleil', name: 'Bracelet Soleil', category: 'bracelets', images: [img('etoile-1', 'Bracelet Soleil'), img('etoile-2', 'Bracelet Soleil, détail')], material: 'Argent 925 de réemploi', weightMg: 3000, sort: 5, price: 5500, stock: 0 }),
    p({ id: 'm6', slug: 'boucles-ecume', name: 'Boucles Écume', category: 'boucles-d-oreilles', collection: 'lagune', images: [img('ecume-1', 'Boucles d’oreilles Écume')], material: 'Argent 925 de réemploi', weightMg: 2400, edition: 'made_to_order', sort: 6, price: 7200, stock: 3 }),
    p({ id: 'm7', slug: 'joncs-triple-lien', name: 'Joncs Triple lien', category: 'bracelets', collection: 'eclats', images: [img('triple-lien-1', 'Trois joncs')], material: 'Argent 925 de réemploi', weightMg: 18500, sort: 7, price: 16000, stock: 1, edition: 'unique' }),
    p({ id: 'm8', slug: 'pendentif-maillon', name: 'Pendentif Maillon', category: 'colliers', images: [img('maillon-1', 'Pendentif Maillon'), img('maillon-2', 'Pendentif Maillon, détail')], material: 'Argent 925 de réemploi', weightMg: 4100, sort: 8,
      variants: [
        { id: 'm8-40', label: 'Chaîne 40 cm', size: '40 cm', priceCents: 7800, available: 2 },
        { id: 'm8-45', label: 'Chaîne 45 cm', size: '45 cm', priceCents: 8200, available: 2 },
      ] }),
    p({ id: 'm9', slug: 'collier-coeur', name: 'Collier Cœur', category: 'colliers', images: [img('coeur-1', 'Collier Cœur')], material: 'Argent 925 de réemploi', weightMg: 3500, sort: 9, price: 6900, stock: 2 }),
    p({ id: 'm10', slug: 'ras-de-cou-dentelle', name: 'Ras-de-cou Dentelle', category: 'colliers', collection: 'hiver-2024', images: [img('dentelle-noir', 'Ras-de-cou Dentelle noir'), img('dentelle-blanc', 'Ras-de-cou Dentelle blanc')], material: 'Argent 925 de réemploi', sort: 10, price: 9500, stock: 0 }),
  ],
};

export const fixtureSettings: SiteSettings = {
  ...defaultSettings(),
  shipping: { ...defaultSettings().shipping, freeFromCents: 8000 },
  legal: {
    businessName: 'Atelier des Lices (atelier fictif)',
    status: 'micro',
    siret: '00000000000000',
    address: '12 rue fictive, 35000 Rennes',
    email: 'bonjour@atelier-des-lices.example',
    director: 'Camille Exemple',
    vatFranchise: true,
    withdrawalDays: 14,
  },
};
