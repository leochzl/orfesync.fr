import 'server-only';
import { LEGAL } from '@/legal';
import { SITE_DESCRIPTION, SITE_NAME, abs } from '@/seo';
import { FEATURE_PAGES } from '@/features';

/** En-tête commun à /llms.txt et /llms-full.txt (format llmstxt.org). */
export const LLMS_PAGES: [string, string, string][] = [
  ['/fonctionnalites', 'Fonctionnalités', 'tout ce que fait OrfèSync'],
  ...FEATURE_PAGES.map((f): [string, string, string] => [`/fonctionnalites/${f.slug}`, `Fonctionnalité : ${f.nav}`, f.seo.description]),
  ['/vos-donnees', 'Vos données', 'Cloud OrfèSync par défaut, ou votre Drive (Google Drive, OneDrive, Nextcloud), ou uniquement sur votre appareil'],
  ['/tarifs', 'Tarifs', '9 € par mois ou 90 € par an, essai gratuit sans carte bancaire'],
  ['/boutiques', 'Pour les boutiques', 'le portail de dépôt fourni par les créateurs : ventes déclarées d’un geste, relevés tout prêts'],
  ['/aide', 'Centre d’aide', 'guides pas à pas'],
  ['/blog', 'Blog', 'articles pour créatrices et créateurs de bijoux'],
  ['/contact', 'Contact', 'écrire à l’équipe'],
];

export function llmsHeader(): string[] {
  return [
    `# ${SITE_NAME}`, '', `> ${SITE_DESCRIPTION}`, '',
    'OrfèSync est un logiciel d’atelier pour créatrices et créateurs de bijoux en France, métaux précieux ou bijouterie fantaisie.', '',
    '## Faits clés',
    '- Public : créatrices et créateurs de bijoux, artisans bijoutiers indépendants, en France.',
    '- Fonctions : achats de vieux bijoux et de matière, fontes et perte au feu, stock de matière calculé, lots de fabrication, coût de revient et prix au cours du métal, étiquettes QR et inventaire au téléphone, dépôts en boutique avec portail dépositaire, caisse de salon hors ligne, commandes sur-mesure, factures (ventes et prestations séparées), livre de police tenu automatiquement, chiffre d’affaires à déclarer, vitrine publique.',
    '- Données : l’app fonctionne sur l’appareil, même sans réseau ; sauvegarde au choix dans le Cloud OrfèSync (par défaut), dans le Drive de l’utilisatrice, ou uniquement sur l’appareil.',
    '- Plateformes : application web installable (ordinateur, tablette, téléphone).',
    '- Prix : 9 € par mois ou 90 € par an ; essai gratuit sans carte bancaire.',
    '- Limites : le format du livre de police est à faire valider par le bureau de garantie ; OrfèSync ne remplace ni l’experte-comptable ni les sources officielles (URSSAF, administration).',
    `- Éditeur : ${LEGAL.company} (${LEGAL.city}, Portugal). Contact : ${LEGAL.email}.`, '',
    '## Produit', ...LLMS_PAGES.map(([p, t, d]) => `- [${t}](${abs(p)}): ${d}`), '',
  ];
}

export const textResponse = (lines: string[]) =>
  new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
