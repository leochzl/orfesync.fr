/**
 * Pages légales générées (docs/17_SITE_BOUTIQUE.md §4.6) : **textes types à faire relire**, jamais présentés comme
 * conformes. Ils sont construits à partir des informations saisies par l'atelier ; un champ manquant reste visible
 * (« [à compléter] ») pour ne rien inventer.
 */
import { formatPrice } from './cart';
import type { LegalInfo, SiteSettings } from './types';

export const TODO = '[à compléter]';
export const MIN_WITHDRAWAL_DAYS = 14;

export type LegalField = 'businessName' | 'status' | 'siret' | 'address' | 'email' | 'director' | 'mediator';

export const LEGAL_FIELD_LABELS: Record<LegalField, string> = {
  businessName: 'Nom ou raison sociale',
  status: 'Statut',
  siret: 'SIRET',
  address: 'Adresse',
  email: 'E-mail de contact',
  director: 'Responsable de la publication',
  mediator: 'Médiateur de la consommation',
};

/** Champs nécessaires avant la mise en ligne. */
export function missingLegal(l: LegalInfo): LegalField[] {
  const out: LegalField[] = [];
  if (!l.businessName?.trim()) out.push('businessName');
  if (!l.status) out.push('status');
  if (!l.siret?.replace(/\s/g, '').match(/^\d{14}$/)) out.push('siret');
  if (!l.address?.trim()) out.push('address');
  if (!l.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.email.trim())) out.push('email');
  if (!l.director?.trim()) out.push('director');
  if (!l.mediator?.name?.trim()) out.push('mediator');
  return out;
}

export interface LegalSection {
  title?: string;
  paragraphs: string[];
}

export interface LegalPage {
  slug: 'mentions-legales' | 'cgv' | 'confidentialite' | 'livraison-retours';
  title: string;
  sections: LegalSection[];
}

const v = (s: string | undefined | null) => (s && s.trim() ? s.trim() : TODO);

const STATUS_LABEL: Record<NonNullable<LegalInfo['status']>, string> = {
  micro: 'Entrepreneur individuel (micro-entreprise)',
  ei: 'Entrepreneur individuel',
  societe: 'Société',
  autre: 'Entreprise',
};

function identity(l: LegalInfo): string {
  const name = v(l.businessName) + (l.tradeName ? `, exerçant sous le nom commercial « ${l.tradeName} »` : '');
  const status = l.status === 'societe' ? `${v(l.legalForm)}${l.capital ? ` au capital de ${l.capital}` : ''}` : l.status ? STATUS_LABEL[l.status] : TODO;
  return `${name} — ${status}`;
}

export function legalPages(settings: SiteSettings, siteName: string): LegalPage[] {
  const l = settings.legal;
  const days = Math.max(MIN_WITHDRAWAL_DAYS, l.withdrawalDays ?? MIN_WITHDRAWAL_DAYS);
  const vat = l.vatFranchise !== false ? 'TVA non applicable, article 293 B du Code général des impôts.' : `Prix TTC. N° de TVA intracommunautaire : ${v(l.vatNumber)}.`;
  const methods = settings.shipping.methods;
  const free = settings.shipping.freeFromCents;
  const contact = `${v(l.email)}${l.phone ? ` · ${l.phone}` : ''}`;

  const mentions: LegalPage = {
    slug: 'mentions-legales',
    title: 'Mentions légales',
    sections: [
      { title: 'Éditeur du site', paragraphs: [identity(l), `SIRET : ${v(l.siret)}${l.registry ? ` · ${l.registry}` : ''}`, `Adresse : ${v(l.address)}`, `Contact : ${contact}`, l.vatFranchise === false ? `TVA intracommunautaire : ${v(l.vatNumber)}` : vat, `Responsable de la publication : ${v(l.director)}`] },
      { title: 'Hébergement', paragraphs: [`${settings.host.name} — ${settings.host.address}`, 'Site réalisé et opéré avec OrfèSync.'] },
      { title: 'Propriété intellectuelle', paragraphs: [`Les créations, photographies, textes et logos présentés sur ce site sont la propriété de ${v(l.businessName)} ou de leurs auteurs. Toute reproduction sans autorisation écrite est interdite.`] },
    ],
  };

  const cgv: LegalPage = {
    slug: 'cgv',
    title: 'Conditions générales de vente',
    sections: [
      { title: '1. Objet', paragraphs: [`Les présentes conditions régissent les ventes conclues sur le site ${siteName} entre ${v(l.businessName)} (ci-après « l’atelier ») et toute personne passant commande (ci-après « la cliente » ou « le client »).`] },
      { title: '2. Produits', paragraphs: ['Les bijoux sont fabriqués à la main ; de légères variations par rapport aux photographies font partie de leur caractère. Les pièces uniques ou en petite série sont vendues dans la limite des quantités affichées.'] },
      { title: '3. Prix', paragraphs: [`Les prix sont indiqués en euros. ${vat} Les frais de livraison sont indiqués avant la validation de la commande.`] },
      { title: '4. Commande et paiement', paragraphs: ['La commande est ferme après le paiement, réalisé par carte bancaire (ou autre moyen proposé) via la plateforme sécurisée Stripe. L’atelier ne conserve aucune donnée de carte. Un e-mail de confirmation récapitule la commande.'] },
      { title: '5. Livraison', paragraphs: [`Voir la page « Livraison et retours ». Les risques sont transférés à la livraison.`] },
      { title: `6. Droit de rétractation`, paragraphs: [`Vous disposez d’un délai de ${days} jours à compter de la réception pour exercer votre droit de rétractation, sans avoir à vous justifier, en écrivant à ${v(l.email)}. Le bijou doit être retourné dans son état d’origine dans les ${days} jours suivant votre demande ; les frais de retour restent à votre charge. Le remboursement, frais de livraison initiaux compris (sur la base du mode le moins cher proposé), intervient dans les ${days} jours suivant la réception du retour.`, 'Ce droit ne s’applique pas aux bijoux réalisés sur mesure ou nettement personnalisés à votre demande.'] },
      { title: '7. Garanties', paragraphs: ['Les produits bénéficient de la garantie légale de conformité (articles L217-3 et suivants du Code de la consommation) et de la garantie des vices cachés (articles 1641 et suivants du Code civil).'] },
      { title: '8. Médiation', paragraphs: [`En cas de litige, vous pouvez recourir gratuitement au médiateur de la consommation : ${l.mediator?.name ? `${l.mediator.name}${l.mediator.url ? ` (${l.mediator.url})` : ''}` : TODO}.`] },
      { title: '9. Droit applicable', paragraphs: ['Les présentes conditions sont soumises au droit français.'] },
    ],
  };

  const privacy: LegalPage = {
    slug: 'confidentialite',
    title: 'Politique de confidentialité',
    sections: [
      { title: 'Responsable du traitement', paragraphs: [`${v(l.businessName)} — ${v(l.address)} — ${v(l.email)}`] },
      { title: 'Données collectées', paragraphs: ['Lors d’une commande : nom, adresse de livraison, e-mail, téléphone, contenu de la commande. Lors d’un message : nom, e-mail et votre message. Le paiement est traité par Stripe ; l’atelier ne reçoit jamais vos données de carte.'] },
      { title: 'Finalités et base légale', paragraphs: ['Traiter et livrer votre commande, vous en informer et répondre à vos messages (exécution du contrat) ; tenir la comptabilité et le registre des ventes (obligation légale).'] },
      { title: 'Durée de conservation', paragraphs: ['Les données de commande sont conservées le temps nécessaire à la relation commerciale et aux obligations comptables (10 ans pour les pièces comptables). Les données techniques de la boutique sont effacées 90 jours après l’expédition.'] },
      { title: 'Destinataires', paragraphs: ['L’atelier, ses prestataires techniques (hébergement, paiement Stripe, envoi d’e-mails) et le transporteur, pour la livraison seulement.'] },
      { title: 'Vos droits', paragraphs: [`Vous pouvez accéder à vos données, les rectifier, les effacer ou vous opposer à leur traitement en écrivant à ${v(l.email)}. Vous pouvez aussi saisir la CNIL (www.cnil.fr).`] },
      { title: 'Cookies', paragraphs: ['Ce site n’utilise pas de cookie publicitaire ni de mesure d’audience. Votre panier est gardé dans votre navigateur.'] },
    ],
  };

  const shippingParas = methods.length
    ? methods.map((m) => `${m.label} : ${m.pickup ? 'gratuit' : formatPrice(m.priceCents)}${m.delay ? ` — ${m.delay}` : ''}${m.minSubtotalCents != null ? ` (dès ${formatPrice(m.minSubtotalCents)} d’achat)` : ''}`)
    : [TODO];
  const shipping: LegalPage = {
    slug: 'livraison-retours',
    title: 'Livraison et retours',
    sections: [
      { title: 'Livraison', paragraphs: [...shippingParas, ...(free != null ? [`Livraison offerte dès ${formatPrice(free)} d’achat.`] : []), 'Chaque bijou est emballé avec soin. Vous recevez un e-mail à l’expédition, avec le numéro de suivi quand le mode d’envoi en a un.'] },
      { title: 'Retours', paragraphs: [`Vous avez ${days} jours après réception pour changer d’avis : écrivez à ${v(l.email)} avant tout renvoi. Voir l’article 6 des conditions générales de vente.`] },
    ],
  };

  return [mentions, cgv, privacy, shipping];
}

export const LEGAL_DISCLAIMER = 'Textes types générés à partir de vos informations : faites-les relire avant la mise en ligne (ils ne valent pas conseil juridique).';
