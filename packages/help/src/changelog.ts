import type { ChangelogEntry } from './types';

/** Nouveautés, de la plus récente à la plus ancienne. Écrites pour la créatrice, pas pour l'équipe technique. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-12',
    title: 'WooCommerce et un centre d’aide complet',
    items: [
      'Boutique en ligne : WooCommerce rejoint Squarespace, Shopify et Etsy (catalogue, commandes, fichier produits à réimporter).',
      'Plus de quarante guides pas à pas : matières, modèles, commandes sur-mesure, boutique en ligne, Ma compta, inventaire, poinçonnage, certificats…',
      'Nouvelle rubrique « Mes routines » : ce qu’il y a à faire chaque semaine, chaque mois et chaque année.',
    ],
    article: 'boutique-en-ligne',
  },
  {
    date: '2026-12-09',
    title: 'Lancement d’OrfèSync',
    items: [
      'Le logiciel d’atelier des créatrices et créateurs de bijoux : matière, fabrication, confiés, ventes, livre de police et compta.',
      'Achats de vieux bijoux, fontes avec perte au feu, lots de fabrication et prix calculés au cours du métal.',
      'Étiquettes QR, inventaire au téléphone, dépôts en boutique avec portail, caisse de salon hors ligne.',
      'Livre de police tenu automatiquement, factures avec ventes et prestations séparées.',
      'Vos données au choix : Cloud OrfèSync, votre Drive, ou uniquement sur votre appareil.',
    ],
    article: 'premiere-heure',
  },
];
