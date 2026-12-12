import { Building2, Cloud, Coins, CreditCard, Database, FlaskConical, Gift, Hash, KeyRound, LayoutGrid } from 'lucide-react';
import { matches } from '@/components/ui/search-input';

/**
 * Réglages : menu vertical groupé, une section par page (docs/13_ERGONOMIE.md, repris d'OrthoSync docs/26_PARAMETRES.md §2 bis).
 * Les identifiants sont ceux des anciens onglets (`/reglages?onglet=…`) : liens, e-mails et retours OAuth restent valides.
 * Partagé avec la palette ⌘K (« Réglages › … »).
 */
export type SettingsSection = 'atelier' | 'modules' | 'prix' | 'numerotation' | 'stockage' | 'donnees' | 'test' | 'securite' | 'abonnement' | 'parrainage';

export interface SettingsItem { id: SettingsSection; label: string; icon: typeof Building2; keywords: string }

export const SETTINGS_GROUPS: { label: string; items: SettingsItem[] }[] = [
  { label: 'Mon atelier', items: [
    { id: 'atelier', label: 'Atelier & documents', icon: Building2, keywords: 'atelier prénom nom commercial raison sociale siret statut micro-entreprise tva adresse e-mail téléphone métaux précieux poinçon de maître bureau de garantie déclaration d’existence iban délai de paiement pied de facture logo couleur identité des documents' },
    { id: 'modules', label: 'Mes modules', icon: LayoutGrid, keywords: 'modules masquer afficher menu commandes confiés dépôts salons compta vitrine boutique en ligne' },
  ] },
  { label: 'Ventes & prix', items: [
    { id: 'prix', label: 'Mes prix & cours', icon: Coins, keywords: 'prix taux horaire coefficient pro public arrondi rachat particuliers perte au feu fonte urssaf fréquence mensuelle trimestrielle versement libératoire cours des métaux or argent platine gramme' },
    { id: 'numerotation', label: 'Numérotation', icon: Hash, keywords: 'numérotation série appareil numéro facture devis avoir acompte' },
  ] },
  { label: 'Données', items: [
    { id: 'stockage', label: 'Sauvegarde & synchro', icon: Cloud, keywords: 'sauvegarde synchronisation synchro google drive onedrive nextcloud cloud plusieurs appareils ipad téléphone restaurer fusionner fichier orfe' },
    { id: 'donnees', label: 'Import & export', icon: Database, keywords: 'import export excel tableur csv shopify squarespace etsy woocommerce boutique en ligne tout exporter modèle annuler un import effacer cet appareil prêté revendu' },
    { id: 'test', label: 'Données de test', icon: FlaskConical, keywords: 'données de test démo démonstration atelier d’exemple essayer tout supprimer remise à zéro repartir de zéro' },
  ] },
  { label: 'Compte', items: [
    { id: 'securite', label: 'Sécurité', icon: KeyRound, keywords: 'sécurité mot de passe connexion compte déconnecter mes autres appareils' },
    { id: 'abonnement', label: 'Abonnement', icon: CreditCard, keywords: 'abonnement essai paiement carte bancaire facture reçu résilier formule' },
    { id: 'parrainage', label: 'Parrainage', icon: Gift, keywords: 'parrainage lien qr code inviter recommander faire découvrir mois offert' },
  ] },
];

export const SETTINGS_ITEMS = SETTINGS_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));

/** Autres mots déjà vus dans des liens ou des guides → section. */
const LEGACY: Record<string, SettingsSection> = {
  infos: 'atelier', identite: 'atelier', cours: 'prix', urssaf: 'prix', synchro: 'stockage', sauvegarde: 'stockage',
  import: 'donnees', export: 'donnees', demo: 'test', compte: 'securite', 'mot-de-passe': 'securite',
};

export function toSettingsSection(raw: string | null | undefined): SettingsSection | undefined {
  if (!raw) return undefined;
  return SETTINGS_ITEMS.some((i) => i.id === raw) ? (raw as SettingsSection) : LEGACY[raw];
}

export const settingsHref = (s: SettingsSection) => `/reglages?onglet=${s}`;

/** Recherche « Rechercher un réglage » : libellé + mots-clés, sans accents, mots en ordre libre. */
export function searchSettings(q: string, limit = 6) {
  if (q.trim().length < 2) return [];
  return SETTINGS_ITEMS.filter((i) => matches(`${i.label} ${i.group} ${i.keywords}`, q)).slice(0, limit);
}
