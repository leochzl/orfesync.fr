/**
 * Où trouver l'export du relevé, banque par banque (docs/12_RELEVE_BANCAIRE.md).
 * Chemins indicatifs (« en général ») : les menus changent d'une banque en ligne à l'autre, à faire vérifier sur le terrain.
 */
export interface BankGuide { id: string; name: string; steps: string[] }

const generic = (where: string, button: string, formats = 'CSV ou OFX') => [
  `Sur ordinateur, connectez-vous à votre banque en ligne et ouvrez ${where}.`,
  `Cliquez sur « ${button} ».`,
  `Choisissez le format ${formats}, et la période indiquée ci-dessous.`,
];

export const BANK_GUIDES: BankGuide[] = [
  { id: 'credit_agricole', name: 'Crédit Agricole', steps: generic('votre compte professionnel', 'Télécharger'), },
  { id: 'bnp', name: 'BNP Paribas', steps: generic('votre compte professionnel (Mes comptes)', 'Télécharger mes opérations', 'CSV (tableur) ou OFX') },
  { id: 'societe_generale', name: 'Société Générale', steps: generic('votre compte professionnel', 'Télécharger les opérations', 'CSV ou Money (OFX)') },
  { id: 'lcl', name: 'LCL', steps: generic('votre compte professionnel (Mes comptes)', 'Télécharger') },
  { id: 'banque_populaire', name: 'Banque Populaire', steps: generic('votre compte professionnel', 'Télécharger les opérations') },
  { id: 'caisse_epargne', name: 'Caisse d’Épargne', steps: generic('votre compte professionnel', 'Télécharger les opérations') },
  { id: 'credit_mutuel', name: 'Crédit Mutuel / CIC', steps: generic('le menu « Comptes »', 'Téléchargement', 'CSV ou OFX, en cochant le compte professionnel') },
  { id: 'banque_postale', name: 'La Banque Postale', steps: generic('votre compte professionnel', 'Télécharger vos opérations') },
  { id: 'boursobank', name: 'BoursoBank', steps: generic('votre compte professionnel, onglet des opérations', 'Exporter', 'CSV') },
  { id: 'qonto', name: 'Qonto', steps: ['Sur ordinateur, ouvrez Qonto et allez dans « Transactions ».', 'Cliquez sur « Exporter ».', 'Choisissez le format CSV et la période indiquée ci-dessous.'] },
  { id: 'shine', name: 'Shine', steps: ['Sur ordinateur, ouvrez Shine et allez dans vos transactions.', 'Cliquez sur « Exporter ».', 'Choisissez le format CSV et la période indiquée ci-dessous.'] },
  { id: 'autre', name: 'Une autre banque', steps: ['Sur ordinateur, ouvrez votre compte professionnel dans votre banque en ligne.', 'Cherchez « Télécharger », « Exporter » ou « Relevé d’opérations ».', 'Choisissez le format CSV, Excel (CSV), OFX, Money ou Quicken OFX, et la période indiquée ci-dessous.'] },
];

export const bankGuide = (id?: string) => BANK_GUIDES.find((b) => b.id === id);
