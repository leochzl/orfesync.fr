import type { Metadata } from 'next';
import { JsonLd, breadcrumbLd, pageMeta, webPageLd } from '@/seo';
import { PageHero } from '@/components/ui';
import { PricingSheets } from '@/components/pricing-sheets';
import { FaqFolder } from '@/components/faq';
import { SitePricing } from '@/components/site/site-pricing';

const TITLE = 'Tarifs : 9 € par mois, tout inclus';
const DESCRIPTION = 'OrfèSync, le logiciel d’atelier des créatrices de bijoux : 9 € par mois ou 90 € par an, tout inclus (matière, fabrication, confiés, salons, factures, livre de police). Essai gratuit sans carte bancaire.';
export const metadata: Metadata = pageMeta({ path: '/tarifs', title: TITLE, description: DESCRIPTION });

export default function Pricing() {
  return (
    <>
      <JsonLd data={[webPageLd('/tarifs', TITLE, DESCRIPTION), breadcrumbLd([{ name: 'Tarifs', path: '/tarifs' }])]} />
      <PageHero eyebrow="tarifs" aside="sans surprise" title={<>Un prix. <span className="text-garnet-600">Tout inclus.</span></>} intro="L’app complète, sans option payante : 9 € par mois, ou 90 € par an. Essai gratuit, sans carte bancaire. Votre boutique Shopify ou Squarespace s’y relie sans supplément ; avec un site OrfèSync : 19 € par mois, app comprise." />
      <div className="-mt-24 lg:-mt-32"><PricingSheets heading={false} /></div>
      <SitePricing compact />
      <FaqFolder tab="Tarifs" items={[
        ['Comment fonctionne l’essai gratuit ?', 'Vous créez votre compte dans l’app, sans carte bancaire. L’essai démarre à votre première connexion, avec toutes les fonctionnalités. Sa durée est affichée dans vos réglages.'],
        ['Que deviennent mes données si j’arrête ?', 'Rien n’est effacé. L’app passe en lecture seule : vous consultez tout et vous exportez ce que vous voulez. Vous reprenez où vous en étiez en vous abonnant.'],
        ['Y a-t-il des frais en plus ?', 'Non. Le prix comprend tous les modules, le Cloud OrfèSync, le cours des métaux, le portail boutique et la vitrine. Votre terminal de paiement par carte, si vous en avez un, reste le vôtre. La synchronisation avec votre boutique Shopify ou Squarespace (par API, ou par export) est comprise. Seul le site OrfèSync est une offre à part, à 19 € par mois, app comprise.'],
        ['L’abonnement est-il une charge professionnelle ?', 'Une facture est disponible à chaque paiement dans vos réglages. Son traitement comptable dépend de votre régime : demandez à votre experte-comptable.'],
        ['Nous sommes plusieurs à l’atelier : comment faire ?', 'Un compte par atelier pour l’instant. Écrivez-nous si vous travaillez à plusieurs : nous construisons cette offre avec les ateliers intéressés.'],
      ]} />
    </>
  );
}
