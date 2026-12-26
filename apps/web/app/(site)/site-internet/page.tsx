import type { Metadata } from 'next';
import { JsonLd, breadcrumbLd, pageMeta, webPageLd } from '@/seo';
import { Check } from '@/components/icons';
import { Note } from '@/components/ui';
import { FaqFolder } from '@/components/faq';
import { SiteHero } from '@/components/site/site-hero';
import { SiteEditor, SiteOffer, SitePayments, SitePlatforms, SiteSteps, SiteSync } from '@/components/site/site-sections';
import { SiteQuoteForm } from '@/components/site/site-quote-form';
import { SitePricing } from '@/components/site/site-pricing';

/** Page du service « création de site relié à OrfèSync » (docs/16_SITE_CONNECTE.md). */
const TITLE = 'Création de site pour créatrices de bijoux, relié à votre atelier';
const DESCRIPTION = 'Site sur mesure ou boutique Squarespace, Shopify, WooCommerce, Wix existante, reliés à OrfèSync : photos, prix et stock à jour tout seuls, paiement Stripe, commandes reversées dans l’app.';
export const metadata: Metadata = pageMeta({ path: '/site-internet', title: TITLE, description: DESCRIPTION });

// Réponses validées par Léo le 2026-12-15 (docs/16_SITE_CONNECTE.md §4). « Mon site » : à livrer avec le premier site.
const FAQ: [string, string][] = [
  ['J’ai déjà une boutique Squarespace, Shopify, WooCommerce, Wix ou Etsy : dois-je en changer ?', 'Non. Nous pouvons relier votre boutique actuelle à OrfèSync : stock, prix et photos y sont mis à jour, les commandes reviennent dans l’app. Ce qu’une plateforme laisse synchroniser dépend de son offre et de votre formule : nous le vérifions avec vous avant le devis. L’échange par fichiers reste disponible dans l’app.'],
  ['Faut-il être abonnée à OrfèSync ?', 'Oui, et c’est tout : relier votre boutique Shopify ou Squarespace est compris dans l’abonnement à 9 € par mois (par API, ou par export si vous préférez). Le site et la boutique OrfèSync sont à 19 € par mois, app comprise. Vous n’avez jamais deux abonnements à payer.'],
  ['À qui appartiennent le site et le nom de domaine ?', 'À vous. Le nom de domaine est enregistré au nom de votre atelier, et les textes et photos restent les vôtres.'],
  ['Comment se passent les paiements en ligne ?', 'Par défaut avec Stripe, ou avec le prestataire de votre choix ; si vous gardez Shopify ou Squarespace, leur propre paiement continue de fonctionner. Avec Stripe, que nous configurons avec vous : carte bancaire, Apple Pay, Google Pay, PayPal ou paiement en plusieurs fois selon vos réglages. L’argent arrive directement sur votre compte bancaire, OrfèSync ne le touche jamais ; Stripe prélève ses frais à chaque paiement, sans abonnement.'],
  ['Combien ça coûte, et en combien de temps ?', 'Boutique connectée : rien de plus que l’abonnement OrfèSync, 9 € par mois. Site & boutique OrfèSync : création à partir de 1 490 € selon le nombre de pages et ce que vous avez déjà (photos, textes, logo), puis 19 € par mois, hébergement compris. Le délai dépend du projet : il figure dans le devis.'],
  ['Je pourrai modifier mon site moi-même ?', 'Oui. L’écran « Mon site » d’OrfèSync vous permet de réécrire vos textes, changer vos photos et publier, sans code. Vos bijoux, vos prix et votre stock, eux, se mettent à jour tout seuls.'],
];

export default function SiteInternet() {
  return (
    <>
      <JsonLd data={[webPageLd('/site-internet', TITLE, DESCRIPTION), breadcrumbLd([{ name: 'Votre site internet', path: '/site-internet' }])]} />
      <SiteHero />
      {/* rideau : la suite de la page recouvre la scène épinglée avant qu'elle ne se décroche */}
      <div className="rules relative z-10 bg-(--bg) shadow-[0_-24px_60px_-30px_oklch(0.36_0.12_20/0.35)]">
      <SiteOffer />
      <SiteSync />
      <SitePlatforms />
      <SitePayments />
      <SiteEditor />
      <SitePricing />
      <SiteSteps />
      <FaqFolder items={FAQ} note="avant de vous lancer" />
      <section id="devis" className="wrap cols scroll-mt-20 gap-y-12 py-24 lg:py-32">
        <div className="col-span-full lg:col-span-5">
          <Note rotate={-3}>demande de devis</Note>
          <h2 className="display mt-6 text-[48px] sm:text-[76px]">Parlons de <span className="text-garnet-600">votre site.</span></h2>
          <p className="mt-8 max-w-[440px] text-[17px] leading-relaxed text-ink/70">Quelques lignes suffisent : qui vous êtes, ce que vous vendez, ce que le site doit faire. Nous revenons vers vous par e-mail pour un premier échange.</p>
          <ul className="mt-10 border-t border-dashed border-garnet-400/60 text-[16px]">
            {['Gratuit et sans engagement', 'Une proposition claire, chiffrée, sans jargon', 'La même équipe que l’app OrfèSync'].map((x) => <li key={x} className="flex gap-3 border-b border-dashed border-garnet-400/60 py-3.5"><Check className="mt-0.5 size-5 text-garnet-600" strokeWidth={1.5} />{x}</li>)}
          </ul>
        </div>
        <div className="col-span-full lg:col-span-6 lg:col-start-7">
          <SiteQuoteForm />
        </div>
      </section>
      </div>
    </>
  );
}
