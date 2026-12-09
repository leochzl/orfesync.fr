import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL, legalAddress } from '@/legal';
import { H, LegalPage, Mail } from '@/components/legal-page';
import { pageMeta } from '@/seo';

export const metadata: Metadata = pageMeta({ path: '/cgv', title: 'Conditions générales de vente', description: 'Conditions de l’abonnement OrfèSync : essai gratuit, prix, paiement, renouvellement, résiliation, fin d’essai.' });

/** Texte de travail, à faire relire par un juriste avant la mise en ligne. */
export default function Page() {
  return (
    <LegalPage eyebrow="conditions de vente" title="Conditions générales de vente" intro={<>Ces conditions régissent l’abonnement au service OrfèSync, vendu par {LEGAL.company} ({legalAddress()}). Elles complètent les <Link href="/cgu">conditions générales d’utilisation</Link>.</>}>
      <H>Vendeur</H>
      <p>{LEGAL.company}, {LEGAL.form}. NIPC {LEGAL.nipc}, TVA {LEGAL.vat}. Immatriculation : {LEGAL.registry}. Contact : <Mail />.</p>

      <H>Essai gratuit</H>
      <p>Un essai gratuit, sans moyen de paiement, démarre à la première connexion et donne accès à toutes les fonctionnalités. Sa durée est indiquée dans l’application au moment de l’inscription. À son terme, l’utilisatrice choisit de s’abonner ou non.</p>

      <H>Formules et prix</H>
      <ul>
        <li>Formule mensuelle : 9 € TTC par mois, sans engagement.</li>
        <li>Formule annuelle : 90 € TTC par an.</li>
      </ul>
      <p>Les prix sont indiqués toutes taxes comprises. Toute évolution de prix est annoncée au moins 30 jours à l’avance et ne s’applique qu’à la période suivante. Les tarifs en vigueur figurent sur la page <Link href="/tarifs">Tarifs</Link>.</p>

      <H>Paiement et renouvellement</H>
      <p>Le paiement s’effectue par carte via notre prestataire de paiement (Stripe). L’abonnement est renouvelé automatiquement à chaque échéance. Une facture est disponible dans l’application à chaque paiement. En cas d’échec de paiement, l’accès complet est maintenu pendant un délai de grâce, le temps de mettre à jour le moyen de paiement.</p>

      <H>Résiliation</H>
      <p>L’utilisatrice peut résilier à tout moment depuis l’application ; la résiliation prend effet à la fin de la période en cours. Aucun remboursement au prorata n’est dû pour la période entamée, sauf disposition légale contraire. [à compléter : conditions de remboursement de la formule annuelle, après relecture juridique.]</p>

      <H>Fin d’essai, fin d’abonnement</H>
      <p>Sans abonnement actif, l’application passe en <strong>lecture seule</strong> : l’utilisatrice consulte et exporte toutes ses données. Rien n’est effacé du fait de la fin d’essai ou d’abonnement. Les publications (vitrine, portails) peuvent être suspendues.</p>

      <H>Droit de rétractation</H>
      <p>Le service est destiné aux professionnels. [à compléter : régime de rétractation applicable aux utilisatrices non professionnelles, après relecture juridique.]</p>

      <H>Médiation et litiges</H>
      <p>En cas de difficulté, écrivez d’abord à <Mail />. Médiateur de la consommation : {LEGAL.mediator}. Les présentes conditions sont régies par le droit portugais, sous réserve des dispositions impératives applicables.</p>
    </LegalPage>
  );
}
