/**
 * Listes fermées du formulaire de devis « création de site » (docs/16_SITE_CONNECTE.md §6).
 * Partagées par le formulaire (client) et la route /api/devis (serveur, qui les revérifie).
 */
export type Choice = { value: string; label: string; hint?: string };

export const PLATFORMS: Choice[] = ['Aucune', 'Squarespace', 'Shopify', 'WooCommerce', 'Etsy', 'Wix', 'Autre'].map((l) => ({ value: l.toLowerCase(), label: l }));
export const NEEDS: Choice[] = [
  { value: 'vitrine', label: 'Site vitrine' },
  { value: 'boutique', label: 'Boutique en ligne' },
  { value: 'reprise', label: 'Reprise d’un site existant' },
  { value: 'identite', label: 'Identité visuelle' },
  { value: 'photos', label: 'Photos des bijoux' },
  { value: 'textes', label: 'Rédaction des textes' },
];
export const OFFERS: Choice[] = [
  { value: 'connectee', label: 'Boutique connectée', hint: 'Shopify ou Squarespace · compris dans les 9 € / mois' },
  { value: 'site', label: 'Site & boutique OrfèSync', hint: 'Création sur mesure · 19 € / mois' },
  { value: 'inconnu', label: 'Je ne sais pas encore', hint: 'On en parle ensemble' },
];
export const TIMINGS: Choice[] = [
  { value: 'vite', label: 'Dès que possible' },
  { value: '3-mois', label: 'D’ici 3 mois' },
  { value: 'pas-presse', label: 'Pas pressée' },
];

export const labelOf = (list: Choice[], v: string) => list.find((c) => c.value === v)?.label;
