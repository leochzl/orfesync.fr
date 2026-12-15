import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { articlesIn, categoryBySlug, usedCategories } from '@/content';
import { PageHero } from '@/components/ui';
import { ArticleGrid, Breadcrumbs, CategoryNav, collectionLd } from '@/components/resources';
import { JsonLd, pageMeta } from '@/seo';

export const dynamicParams = false;
export const generateStaticParams = () => usedCategories().map((c) => ({ category: c.slug }));

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const c = categoryBySlug((await params).category);
  if (!c) return {};
  return pageMeta({ path: `/ressources/categorie/${c.slug}`, title: `${c.name} : guides pour créateurs de bijoux`, description: c.description });
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const c = categoryBySlug((await params).category);
  if (!c) notFound();
  const articles = articlesIn(c);
  const path = `/ressources/categorie/${c.slug}`;
  return (
    <>
      <JsonLd data={collectionLd(path, c.name, c.description, articles)} />
      <PageHero eyebrow="ressources" aside={`${articles.length} guide${articles.length > 1 ? 's' : ''}`} title={<>{c.name}</>} intro={c.description} />
      <Breadcrumbs items={[{ name: 'Ressources', path: '/ressources' }, { name: c.name }]} className="wrap -mt-8 mb-6" />
      <CategoryNav current={c.slug} />
      <ArticleGrid articles={articles} />
      <div className="mb-28" />
    </>
  );
}
