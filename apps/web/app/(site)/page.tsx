import type { Metadata } from 'next';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, pageMeta } from '@/seo';
import { Journey } from '@/components/home/journey';
import { Ledger } from '@/components/home/ledger';
import { Eshop } from '@/components/home/eshop';
import { SiteTeaser } from '@/components/home/site-teaser';
import { PricingSheets } from '@/components/pricing-sheets';
import { FaqFolder } from '@/components/faq';
import { CTA } from '@/components/ui';
import { SIGNUP_URL } from '@/lib';

const FAQ: [string, string][] = [
  ['Je travaille en bijouterie fantaisie : OrfèSync est-il fait pour moi ?', 'Oui. Les modules propres aux métaux précieux (fontes, livre de police, cours de l’or et de l’argent) se masquent d’un clic. Il reste vos modèles, vos lots, votre stock, vos dépôts en boutique, vos salons et vos factures.'],
  ['Le livre de police d’OrfèSync est-il accepté par l’administration ?', 'Nous ne pouvons pas l’affirmer à la place de l’administration. Le registre reprend les informations habituellement demandées, ses lignes ne se modifient pas et s’exportent en PDF ou CSV. Son format est à faire valider par votre bureau de garantie.'],
  ['Où sont mes données ?', 'L’app fonctionne sur votre appareil, même sans réseau. La sauvegarde va, au choix, dans votre propre Google Drive (recommandé), OneDrive ou Nextcloud, dans le Cloud OrfèSync, ou nulle part ailleurs que sur votre appareil.'],
  ['Puis-je l’utiliser au salon, sans réseau ?', 'Oui. La caisse, le scan et l’inventaire fonctionnent hors ligne sur le téléphone. Tout se synchronise dès que le réseau revient.'],
  ['Mes boutiques dépositaires doivent-elles s’inscrire ?', 'Non. Chaque boutique reçoit un lien privé pour voir ses pièces et déclarer une vente. Vous pouvez retirer ce lien à tout moment.'],
  ['Je vends aussi sur WooCommerce, Shopify, Squarespace ou Etsy : comment ça se passe ?', 'Vous importez l’export des commandes de votre boutique : chaque vente sort la pièce de votre stock et compte dans vos recettes. OrfèSync prépare en retour le fichier produits (WooCommerce, Shopify, Squarespace) ou la liste des quantités à reporter (Etsy). Tout passe par des fichiers : rien à installer.'],
  ['OrfèSync remplace-t-il mon experte-comptable ?', 'Non. OrfèSync prépare vos factures, votre livre des recettes et les montants à déclarer ; les seuils, taux et choix de régime restent à vérifier avec votre conseil ou sur les sites officiels.'],
  ['Que se passe-t-il à la fin de l’essai ?', 'Rien n’est effacé : l’app passe en lecture seule, vous consultez et exportez tout. Vous reprenez où vous en étiez en vous abonnant, 9 € par mois ou 90 € par an.'],
];

export const metadata: Metadata = { ...pageMeta({ path: '/', title: `${SITE_NAME} — ${SITE_TAGLINE}`, description: SITE_DESCRIPTION }), title: { absolute: `Logiciel pour créatrices de bijoux : atelier, stock et livre de police | ${SITE_NAME}` } };

export default function Home() {
  return (
    <>
      <Journey />
      <Ledger />
      <Eshop />
      <SiteTeaser />
      <PricingSheets />
      <FaqFolder items={FAQ} />
      <section className="wrap py-24 text-center lg:py-32">
        <h2 className="display text-[44px] sm:text-[72px]">Essayez avec votre <span className="text-garnet-600">vraie matière.</span></h2>
        <p className="mx-auto mt-6 max-w-xl text-[18px] text-ink/70">Essai gratuit, sans carte bancaire. Un atelier d’exemple pour explorer, puis le vôtre.</p>
        <div className="mt-10 flex justify-center"><CTA href={SIGNUP_URL}>Commencer l’essai gratuit</CTA></div>
      </section>
    </>
  );
}
