import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from '@/components/icons';
import { CTA, H2, Note, PageHero, Section } from '@/components/ui';
import { Breadcrumbs } from '@/components/resources';
import { FaqFolder } from '@/components/faq';
import { FEATURE_NAV } from '@/features';
import { allArticles } from '@/content';
import { ID, JsonLd, pageMeta, webPageLd } from '@/seo';
import { SIGNUP_URL } from '@/lib';

/**
 * Page d'atterrissage SEO « logiciel de gestion pour atelier de bijoux » : présente OrfèSync en une page
 * et répartit le lien vers les 9 fonctionnalités et les guides /ressources (maillage interne).
 */
const PATH = '/logiciel-gestion-atelier-bijoux';
const TITLE = 'Logiciel de gestion d’atelier de bijoux pour créateurs';
const DESCRIPTION = 'OrfèSync, logiciel de gestion pour bijoutiers et créateurs de bijoux : stock de matière, fontes, prix au cours, dépôt-vente, salons, factures et livre de police. 9 € par mois.';

const NEEDS: { title: string; text: string; href: string }[] = [
  { title: 'Savoir ce qu’il reste de métal', text: 'Le stock de matière se calcule à partir des achats, des fontes et des fabrications, par métal et par titre. Il ne se saisit jamais à la main.', href: '/fonctionnalites/fonte' },
  { title: 'Chiffrer chaque pièce', text: 'Métal au cours, pierres, apprêts, temps passé : le coût de revient de chaque lot, et un prix de vente que vous décidez en connaissance de cause.', href: '/fonctionnalites/fabrication-prix' },
  { title: 'Suivre les bijoux confiés', text: 'Bons de dépôt, commission, relevés de ventes, retours : chaque pièce en boutique reste suivie, et le dépositaire a son portail.', href: '/fonctionnalites/confies-portail' },
  { title: 'Envoyer un catalogue aux boutiques', text: 'Un catalogue à vos couleurs, avec photos, déclinaisons et prix publics, et une page privée où la boutique indique ses ventes d’un geste.', href: '/catalogue-de-depot' },
  { title: 'Vendre en salon, même sans réseau', text: 'Une caisse qui fonctionne hors ligne, des étiquettes QR, un stand partageable entre créateurs : le stock se met à jour au retour.', href: '/fonctionnalites/salons-caisse' },
  { title: 'Tenir le livre de police sans recopier', text: 'Achats aux particuliers et ventes de métaux précieux : les lignes s’écrivent au fil de l’eau, corrigées par contre-écriture. Les règles restent à valider avec votre bureau de garantie.', href: '/fonctionnalites/livre-de-police' },
  { title: 'Facturer et préparer la déclaration', text: 'Devis, factures, avoirs, ventes et prestations séparées, et le chiffre du mois prêt à reporter. Taux et seuils sont des paramètres datés, à vérifier.', href: '/fonctionnalites/factures-compta' },
];

const FAQ: [string, string][] = [
  ['À qui s’adresse OrfèSync ?', 'Aux créatrices et créateurs de bijoux, bijoutiers et petits ateliers en France, qu’ils travaillent l’or, l’argent ou le bijou fantaisie. Une personne seule peut tout gérer depuis son téléphone, sa tablette ou son ordinateur.'],
  ['Faut-il être connecté à Internet ?', 'Non : OrfèSync fonctionne sur votre appareil, y compris en salon sans réseau. La sauvegarde se fait dans votre propre espace de stockage, dans le Cloud OrfèSync ou seulement sur l’appareil, selon votre choix.'],
  ['Le livre de police est-il reconnu par l’administration ?', 'OrfèSync tient le registre au fil de vos achats et de vos ventes, sans modification possible des lignes passées. La forme exacte attendue dépend de votre activité : faites-la valider par votre bureau de garantie avant de vous en servir comme registre officiel.'],
  ['Combien coûte OrfèSync ?', '9 € par mois ou 90 € par an, toutes les fonctionnalités incluses. L’essai est gratuit et ne demande pas de carte bancaire.'],
  ['Puis-je reprendre mes données existantes ?', 'Oui : un assistant importe vos tableurs (matière, modèles, clients) et les fiches de votre boutique en ligne. Vous pouvez aussi tout exporter à tout moment.'],
];

export const metadata: Metadata = pageMeta({ path: PATH, title: TITLE, description: DESCRIPTION });

export default function SoftwareLanding() {
  const guides = allArticles().slice(0, 6);
  return (
    <>
      <JsonLd data={{ ...webPageLd(PATH, TITLE, DESCRIPTION), mainEntity: { '@id': ID.app } }} />
      <PageHero eyebrow="logiciel de gestion d’atelier" aside="9 € par mois, tout inclus" title={<>Le logiciel de gestion <span className="text-garnet-600">des ateliers de bijoux.</span></>} intro="Matière, fontes, fabrication, prix au cours, dépôts en boutique, salons, factures et livre de police : OrfèSync réunit en un seul outil ce que les créatrices et créateurs de bijoux tiennent d’habitude dans trois carnets et deux tableurs." />
      <Breadcrumbs items={[{ name: 'Logiciel de gestion d’atelier de bijoux' }]} className="wrap -mt-8 mb-16" />

      <Section className="pt-0">
        <Note rotate={-2}>ce qu’il fait pour vous</Note>
        <H2 className="mt-5 max-w-[22ch]">Sept questions qui reviennent chaque semaine à l’atelier.</H2>
        <div className="mt-12 grid border-t border-r border-line md:grid-cols-2 lg:grid-cols-3">
          {NEEDS.map((n) => (
            <Link key={n.href} href={n.href} className="group grain flex flex-col border-b border-l border-line bg-white p-8 transition-colors hover:bg-garnet-50">
              <h3 className="text-[20px] font-medium tracking-tight">{n.title}</h3>
              <p className="mt-3 flex-1 text-[15px] leading-relaxed text-ink/65">{n.text}</p>
              <span className="mt-6 inline-flex items-center gap-2 font-mono text-[12.5px] text-garnet-600">Voir la fonctionnalité <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} /></span>
            </Link>
          ))}
        </div>
      </Section>

      <Section className="pt-0">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <Note rotate={-2}>toutes les fonctionnalités</Note>
            <H2 className="mt-5">De l’achat de métal à la vente, chaque gramme suivi.</H2>
            <p className="mt-5 text-[16.5px] leading-relaxed text-ink/70">Chaque mouvement de matière est noté dans un journal qui ne se réécrit pas : une erreur se corrige par un contre-mouvement. Le stock, le coût de revient, la commission due et le livre de police en découlent, sans double saisie.</p>
          </div>
          <ul className="border-t border-line">
            {FEATURE_NAV.map((f) => (
              <li key={f.slug}><Link href={f.href} className="group flex items-center justify-between gap-4 border-b border-line py-3.5 hover:text-garnet-600"><span><span className="block text-[16px] font-medium">{f.nav}</span><span className="block text-[14px] text-muted">{f.pitch}</span></span><ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-garnet-600" strokeWidth={1.5} /></Link></li>
            ))}
          </ul>
        </div>
      </Section>

      {guides.length > 0 && (
        <Section className="pt-0">
          <Note rotate={-2}>guides pratiques</Note>
          <H2 className="mt-5">Pour aller plus loin.</H2>
          <ul className="mt-8 grid gap-x-10 border-t border-line md:grid-cols-2">
            {guides.map((a) => (
              <li key={a.slug}><Link href={`/ressources/${a.slug}`} className="group flex items-center justify-between gap-4 border-b border-line py-3.5 text-[15.5px] hover:text-garnet-600">{a.title}<ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-garnet-600" strokeWidth={1.5} /></Link></li>
            ))}
          </ul>
          <Link href="/ressources" className="mt-6 inline-block font-mono text-[12.5px] text-muted hover:text-ink">Toutes les ressources →</Link>
        </Section>
      )}

      <FaqFolder tab="Logiciel" items={FAQ} />

      <Section className="text-center">
        <CTA href={SIGNUP_URL}>Essayer gratuitement</CTA>
        <p className="mt-5 text-[14px] text-muted">Sans carte bancaire · <Link href="/tarifs" className="underline-offset-4 hover:text-garnet-600 hover:underline">9 € par mois, tout inclus</Link></p>
      </Section>
    </>
  );
}
