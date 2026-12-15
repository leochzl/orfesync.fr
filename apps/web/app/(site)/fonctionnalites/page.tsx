import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd, abs, breadcrumbLd, pageMeta, webPageLd } from '@/seo';
import { CTA, Note, PageHero, Section } from '@/components/ui';
import { FeaturesScroller, type Block } from '@/components/features-scroller';
import { FeatureNav } from '@/components/feature-nav';
import { DATA_PAGE, FEATURE_NAV, featureBySlug } from '@/features';
import { SIGNUP_URL } from '@/lib';

const TITLE = 'Fonctionnalités du logiciel pour créatrices de bijoux';
const DESCRIPTION = 'Achat de vieux bijoux, fonte, fabrication et prix au cours, étiquettes QR, dépôts en boutique, salons, livre de police, factures : tout ce que fait OrfèSync pour votre atelier.';
export const metadata: Metadata = pageMeta({ path: '/fonctionnalites', title: TITLE, description: DESCRIPTION });

/** 9 blocs, dans l'ordre de la vie d'une pièce ; chacun mène à sa page détaillée. */
const BLOCKS: Block[] = FEATURE_NAV.map((n) => {
  const f = featureBySlug(n.slug)!;
  return { id: f.slug, station: f.station, moment: f.moment, eyebrow: f.nav, title: `${f.title} ${f.accent}`, text: f.summary, points: f.points, href: n.href, more: `Tout savoir : ${f.nav}` };
});

export default function Features() {
  return (
    <>
      <JsonLd data={[
        webPageLd('/fonctionnalites', TITLE, DESCRIPTION),
        breadcrumbLd([{ name: 'Fonctionnalités', path: '/fonctionnalites' }]),
        { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: FEATURE_NAV.map((n, i) => ({ '@type': 'ListItem', position: i + 1, name: n.nav, url: abs(n.href) })) },
      ]} />
      <PageHero eyebrow="fonctionnalités" aside="or, argent ou fantaisie" title={<>Pensé pour votre établi.</>} intro="De l’achat de vieux bijoux à la vente en boutique, chaque gramme est suivi. Et tout ce qui peut se calculer se calcule tout seul : perte au feu, coût de revient, prix au cours, commission, livre de police. Faites défiler, ou allez droit à ce qui vous intéresse." />
      <FeatureNav />
      <div className="pt-10 lg:pt-14">
        <FeaturesScroller blocks={BLOCKS} />
      </div>
      {/* Clôture : les données ne sont pas une fonctionnalité de plus, elles ont leur page */}
      <section className="wrap pt-20 lg:pt-28">
        <div className="sheet-garnet grain grid grid-cols-12 gap-y-8 p-8 sm:p-12 lg:p-16">
          <div className="col-span-full lg:col-span-7">
            <Note dark rotate={-2}>et vos données ?</Note>
            <h2 className="display mt-5 text-[36px] text-white sm:text-[52px]">Vos données, là où vous le décidez.</h2>
            <p className="mt-5 max-w-[60ch] text-[16.5px] leading-relaxed text-white/75">Tout ce que vous venez de voir fonctionne sur votre appareil, même sans réseau. La sauvegarde part dans votre propre Drive, dans le Cloud OrfèSync, ou nulle part ailleurs : vous choisissez, et vous exportez tout quand vous voulez.</p>
          </div>
          <div className="col-span-full flex flex-col justify-end gap-6 lg:col-span-4 lg:col-start-9">
            <ul className="space-y-2.5 text-[15px] text-white/85">
              {['Votre Google Drive, OneDrive ou Nextcloud', 'Ou le Cloud OrfèSync, rien à connecter', 'Ou uniquement sur votre appareil'].map((p) => (
                <li key={p} className="flex gap-2.5"><span className="mt-2 size-1.5 shrink-0 bg-white/70" />{p}</li>
              ))}
            </ul>
            <div><CTA href={DATA_PAGE.href} variant="light">Où vivent vos données</CTA></div>
          </div>
        </div>
      </section>
      <Section className="text-center">
        <CTA href={SIGNUP_URL}>Essayer gratuitement</CTA>
        <p className="mt-5 text-[14px] text-muted">Sans carte bancaire · <Link href="/tarifs" className="underline-offset-4 hover:text-garnet-600 hover:underline">un prix, tout inclus</Link></p>
      </Section>
    </>
  );
}
