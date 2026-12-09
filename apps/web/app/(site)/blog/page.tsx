import type { Metadata } from 'next';
import { allArticles, BLOG_DESCRIPTION, BLOG_TITLE } from '@/content';
import { PageHero } from '@/components/ui';
import { ArticleGrid, Breadcrumbs, collectionLd } from '@/components/resources';
import { JsonLd, pageMeta } from '@/seo';

export const metadata: Metadata = pageMeta({ path: '/blog', title: BLOG_TITLE, description: BLOG_DESCRIPTION });

export default function Blog() {
  const articles = allArticles();
  return (
    <>
      <JsonLd data={collectionLd('/blog', BLOG_TITLE, BLOG_DESCRIPTION, articles)} />
      <PageHero eyebrow="blog" aside="court et pratique" title={<>Des repères pour <span className="text-garnet-600">l’atelier.</span></>} intro="Quelques articles courts, pour s’organiser. Les règles citées évoluent : elles sont à vérifier auprès des sources officielles et de votre conseil." />
      <Breadcrumbs items={[{ name: 'Blog' }]} className="wrap -mt-8 mb-10" />
      <div className="mb-28"><ArticleGrid articles={articles} /></div>
    </>
  );
}
