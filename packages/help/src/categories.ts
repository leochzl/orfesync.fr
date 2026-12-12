import type { HelpCategory } from './types';

/** Ordre = ordre d'affichage dans le centre d'aide (de la première heure aux déclarations). */
export const CATEGORIES: HelpCategory[] = [
  { id: 'demarrer', title: 'Bien démarrer', description: 'Votre première heure, la configuration de l’atelier.', icon: 'Rocket' },
  { id: 'routines', title: 'Mes routines', description: 'Ce qu’il y a à faire chaque semaine, chaque mois et chaque année, dans l’ordre.', icon: 'ListChecks' },
  { id: 'donnees', title: 'Vos données', description: 'Où elles vivent, plusieurs appareils, l’export.', icon: 'ShieldCheck' },
  { id: 'atelier', title: 'Atelier', description: 'Matières, achats de vieux bijoux, fontes, fabrication.', icon: 'Hammer' },
  { id: 'catalogue', title: 'Catalogue', description: 'Modèles, pièces, étiquettes, scan et inventaire.', icon: 'Tags' },
  { id: 'ventes', title: 'Ventes', description: 'Commandes, dépôts en boutique, salons, boutique en ligne, factures, vitrine.', icon: 'Wallet' },
  { id: 'compta', title: 'Ma compta', description: 'Recettes, dépenses, justificatifs, chiffre d’affaires à déclarer.', icon: 'Calculator' },
  { id: 'administratif', title: 'Administratif', description: 'Livre de police, poinçonnage, certificats.', icon: 'FileText' },
  { id: 'compte', title: 'Compte', description: 'Abonnement, essai, contact avec l’équipe.', icon: 'UserCog' },
];
