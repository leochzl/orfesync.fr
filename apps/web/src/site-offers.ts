/**
 * Offres « site » d'OrfèSync (docs/16_SITE_CONNECTE.md §8). L'abonnement comprend l'app OrfèSync (9 €/mois seule).
 * Une seule source : page /site-internet, page /tarifs, encart de l'accueil, formulaire de devis.
 * Prix proposés le 2026-12-15, à confirmer par Léo.
 */
export const SITE_OFFERS = [
  {
    id: 'connectee',
    name: 'Boutique connectée',
    pitch: 'Vous gardez votre boutique Shopify ou Squarespace : nous la relions à OrfèSync.',
    month: 19,
    year: 190,
    setup: 'Mise en place : 290 €, une fois',
    features: [
      'L’app OrfèSync complète comprise',
      'Synchronisation automatique par API avec Shopify ou Squarespace',
      'Produits, photos, prix et stock envoyés depuis l’app',
      'Commandes, clientes et recettes reçues dans l’app',
      'Livre de police rempli à chaque vente en ligne',
      'Paiement et envois gérés par votre plateforme',
    ],
    note: 'Squarespace : offre Commerce Advanced nécessaire.',
  },
  {
    id: 'site',
    name: 'Site & boutique OrfèSync',
    pitch: 'Un site sur mesure à votre image, avec une boutique simple, hébergé et tenu par nous.',
    month: 39,
    year: 390,
    setup: 'Création sur mesure : à partir de 1 490 €',
    features: [
      'L’app OrfèSync complète comprise',
      'Site sur mesure, conçu par Sobo, hébergement et mises à jour compris',
      'Boutique : panier, paiement Stripe, frais de port par zone',
      'Commandes à préparer, expédiées, numéro de suivi envoyé à la cliente',
      'Clientes, commandes et stock synchronisés dans l’app',
      'Textes et photos modifiables depuis l’écran « Mon site »',
    ],
    note: 'Nom de domaine à votre nom. Frais Stripe à chaque paiement.',
    featured: true,
  },
] as const;
export type SiteOfferId = (typeof SITE_OFFERS)[number]['id'];
export const SITE_FROM = Math.min(...SITE_OFFERS.map((o) => o.month));
export const SOBO_URL = 'https://soboweb.agency';
