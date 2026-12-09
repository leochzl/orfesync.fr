import type { HelpCategory } from './types';

/** Ordre = ordre d'affichage dans le centre d'aide (de la première heure aux déclarations). */
export const CATEGORIES: HelpCategory[] = [
  { id: 'demarrer', title: 'Bien démarrer', description: 'Votre première heure, la configuration de l’atelier.', icon: 'Rocket' },
  { id: 'donnees', title: 'Vos données', description: 'Où elles vivent, plusieurs appareils, l’export.', icon: 'ShieldCheck' },
  { id: 'atelier', title: 'Atelier', description: 'Acheter de vieux bijoux, fondre, fabriquer.', icon: 'Hammer' },
  { id: 'catalogue', title: 'Catalogue', description: 'Modèles, pièces, étiquettes et scan.', icon: 'Tags' },
  { id: 'ventes', title: 'Ventes', description: 'Dépôts en boutique, salons, factures, vitrine.', icon: 'Wallet' },
  { id: 'administratif', title: 'Administratif', description: 'Livre de police, chiffre d’affaires à déclarer.', icon: 'FileText' },
  { id: 'compte', title: 'Compte', description: 'Abonnement, essai, contact avec l’équipe.', icon: 'UserCog' },
];
