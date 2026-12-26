/**
 * Offres « site » d'OrfèSync (docs/16_SITE_CONNECTE.md §8). Une seule source : page /site-internet, page /tarifs,
 * encart de l'accueil, formulaire de devis.
 * Prix fixés par Léo le 2026-12-21 : la synchro API Shopify / Squarespace (ou l'export) est comprise dans l'app à 9 €/mois ;
 * le site & boutique OrfèSync est à 19 €/mois, app comprise.
 */
export const SITE_OFFERS = [
  {
    id: 'connectee',
    name: 'Boutique connectée',
    pitch: 'Vous gardez votre boutique Shopify ou Squarespace : elle se relie à OrfèSync, sans supplément.',
    month: 9,
    year: 90,
    setup: 'Compris dans l’abonnement OrfèSync',
    features: [
      'L’abonnement OrfèSync habituel, rien de plus',
      'Synchronisation automatique par API avec Shopify ou Squarespace',
      'Produits, photos, prix et stock envoyés depuis l’app',
      'Commandes, clientes et recettes reçues dans l’app',
      'Livre de police rempli à chaque vente en ligne',
      'Paiement et envois gérés par votre plateforme',
    ],
    note: 'Squarespace : offre Commerce Advanced nécessaire pour l’API. Sinon, travaillez par export : fichiers produits et commandes, dans les deux sens.',
  },
  {
    id: 'site',
    name: 'Site & boutique OrfèSync',
    pitch: 'Un site sur mesure à votre image, avec une boutique simple, hébergé et tenu par nous.',
    month: 19,
    year: 190,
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
/** Prix d'appel de l'offre site (encart d'accueil) : le site & boutique OrfèSync. */
export const SITE_FROM = SITE_OFFERS.find((o) => o.id === 'site')!.month;
export const SOBO_URL = 'https://soboweb.agency';
