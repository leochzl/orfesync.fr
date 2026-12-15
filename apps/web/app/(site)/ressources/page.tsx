import type { Metadata } from 'next';
import { RESOURCES_DESCRIPTION, RESOURCES_TITLE, articlesPage, pageCount } from '@/content';
import { PageHero } from '@/components/ui';
import { ArticleGrid, Breadcrumbs, CategoryNav, Pagination, collectionLd } from '@/components/resources';
import { JsonLd, pageMeta } from '@/seo';

const RSS = { 'application/rss+xml': [{ url: '/ressources/rss.xml', title: 'Ressources OrfèSync' }] };

export const metadata: Metadata = {
  ...pageMeta({ path: '/ressources', title: `${RESOURCES_TITLE} : guides pratiques`, description: RESOURCES_DESCRIPTION }),
  alternates: { canonical: '/ressources', types: RSS },
};

/** Page 1 des ressources (les suivantes : /ressources/page/[page]). */
export default function Resources() {
  const articles = articlesPage(1);
  return (
    <>
      <JsonLd data={collectionLd('/ressources', RESOURCES_TITLE, RESOURCES_DESCRIPTION, articles)} />
      <PageHero eyebrow="ressources" aside="repères datés, à vérifier" title={<>Guides pour <span className="text-garnet-600">l’atelier de bijoux.</span></>} intro="Livre de police, poinçon, prix de vente, stock de matière, dépôt-vente, salons, vente en ligne : des guides concrets pour créatrices et créateurs de bijoux. Les règles citées évoluent : vérifiez-les auprès des sources officielles et de votre conseil." />
      <Breadcrumbs items={[{ name: 'Ressources' }]} className="wrap -mt-8 mb-6" />
      <CategoryNav />
      <ArticleGrid articles={articles} feature />
      <Pagination page={1} total={pageCount()} />
      <div className="mb-28" />
    </>
  );
}
