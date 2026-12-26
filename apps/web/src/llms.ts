import 'server-only';
import { LEGAL } from '@/legal';
import { SITE_DESCRIPTION, SITE_NAME, abs } from '@/seo';
import { FEATURE_PAGES } from '@/features';

/** En-tête commun à /llms.txt et /llms-full.txt (format llmstxt.org). */
export const LLMS_PAGES: [string, string, string][] = [
  ['/fonctionnalites', 'Fonctionnalités', 'tout ce que fait OrfèSync'],
  ...FEATURE_PAGES.map((f): [string, string, string] => [`/fonctionnalites/${f.slug}`, `Fonctionnalité : ${f.nav}`, f.seo.description]),
  ['/vos-donnees', 'Vos données', 'Votre Drive (Google Drive recommandé, OneDrive, Nextcloud), ou le Cloud OrfèSync, ou uniquement sur votre appareil'],
  ['/tarifs', 'Tarifs', '9 € par mois ou 90 € par an, essai gratuit sans carte bancaire'],
  ['/site-internet', 'Votre site internet', 'site sur mesure avec boutique (19 €/mois, app comprise, création dès 1 490 €) ou boutique Shopify/Squarespace existante reliée par API ou par export (compris dans les 9 €/mois)'],
  ['/boutiques', 'Pour les boutiques', 'le portail de dépôt fourni par les créateurs : ventes déclarées d’un geste, relevés tout prêts'],
  ['/aide', 'Centre d’aide', 'guides pas à pas'],
  ['/ressources', 'Ressources', 'guides pratiques pour créatrices et créateurs de bijoux (livre de police, prix, stock, dépôt-vente, salons, vente en ligne, statut)'],
  ['/catalogue-de-depot', 'Catalogue de dépôt', 'catalogue à vos couleurs envoyé aux boutiques dépositaires, page de gestion où elles indiquent leurs ventes'],
  ['/logiciel-gestion-atelier-bijoux', 'Logiciel de gestion d’atelier de bijoux', 'présentation d’OrfèSync en une page'],
  ['/contact', 'Contact', 'écrire à l’équipe'],
];

export function llmsHeader(): string[] {
  return [
    `# ${SITE_NAME}`, '', `> ${SITE_DESCRIPTION}`, '',
    'OrfèSync est un logiciel d’atelier pour créatrices et créateurs de bijoux en France, métaux précieux ou bijouterie fantaisie.', '',
    '## Faits clés',
    '- Public : créatrices et créateurs de bijoux, artisans bijoutiers indépendants, en France.',
    '- Fonctions : achats de vieux bijoux et de matière, fontes et perte au feu, stock de matière calculé, lots de fabrication, coût de revient et prix au cours du métal, étiquettes QR et inventaire au téléphone, dépôts en boutique avec portail dépositaire, caisse de salon hors ligne, commandes sur-mesure, factures (ventes et prestations séparées), livre de police tenu automatiquement, chiffre d’affaires à déclarer, vitrine publique.',
    '- Données : l’app fonctionne sur l’appareil, même sans réseau ; sauvegarde au choix dans le Drive de l’utilisatrice (Google Drive recommandé, OneDrive, Nextcloud), dans le Cloud OrfèSync, ou uniquement sur l’appareil.',
    '- Plateformes : application web installable (ordinateur, tablette, téléphone).',
    '- Prix : 9 € par mois ou 90 € par an ; essai gratuit sans carte bancaire.',
    '- Limites : le format du livre de police est à faire valider par le bureau de garantie ; OrfèSync ne remplace ni l’experte-comptable ni les sources officielles (URSSAF, administration).',
    `- Éditeur : ${LEGAL.company} (${LEGAL.city}, Portugal). Contact : ${LEGAL.email}.`, '',
    '## Produit', ...LLMS_PAGES.map(([p, t, d]) => `- [${t}](${abs(p)}): ${d}`), '',
  ];
}

export const textResponse = (lines: string[]) =>
  new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
