import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { RESOURCES_DESCRIPTION as DESCRIPTION, RESOURCES_TITLE as TITLE, articlesPage, pageCount } from '@/content';
import { Note } from '@/components/ui';
import { ArticleGrid, Breadcrumbs, CategoryNav, Pagination, collectionLd } from '@/components/resources';
import { JsonLd, pageMeta } from '@/seo';

export const dynamicParams = false;
export const generateStaticParams = () => Array.from({ length: Math.max(0, pageCount() - 1) }, (_, i) => ({ page: String(i + 2) }));

const parse = async (params: Promise<{ page: string }>) => Number((await params).page);

export async function generateMetadata({ params }: { params: Promise<{ page: string }> }): Promise<Metadata> {
  const page = await parse(params);
  return pageMeta({ path: `/ressources/page/${page}`, title: `${TITLE} — page ${page}`, description: `${DESCRIPTION} Page ${page} sur ${pageCount()}.` });
}

export default async function ResourcesPage({ params }: { params: Promise<{ page: string }> }) {
  const page = await parse(params);
  if (page === 1) permanentRedirect('/ressources');
  if (!Number.isInteger(page) || page < 1 || page > pageCount()) notFound();
  const articles = articlesPage(page);
  return (
    <>
      <JsonLd data={collectionLd(`/ressources/page/${page}`, `${TITLE} — page ${page}`, DESCRIPTION, articles)} />
      <section className="wrap pt-36 pb-12 lg:pt-44">
        <Breadcrumbs items={[{ name: 'Ressources', path: '/ressources' }, { name: `Page ${page}` }]} className="mb-8" />
        <Note rotate={-3}>ressources</Note>
        <h1 className="display mt-6 text-[48px] sm:text-[72px]">Tous les guides <span className="text-garnet-600">· page {page}</span></h1>
      </section>
      <CategoryNav />
      <ArticleGrid articles={articles} />
      <Pagination page={page} total={pageCount()} />
      <div className="mb-28" />
    </>
  );
}
