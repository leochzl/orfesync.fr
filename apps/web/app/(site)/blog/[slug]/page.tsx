import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { allArticles, frDate, getArticle, related } from '@/content';
import { CTA, Note, Section } from '@/components/ui';
import { Breadcrumbs } from '@/components/resources';
import { featureForArticle } from '@/features';
import { ID, JsonLd, abs, faqLd, pageMeta } from '@/seo';
import { SIGNUP_URL } from '@/lib';

export const dynamicParams = false;
export const generateStaticParams = () => allArticles().map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = getArticle((await params).slug);
  if (!a) return {};
  return pageMeta({ path: `/blog/${a.slug}`, title: a.title, description: a.description, type: 'article', extra: { publishedTime: a.date, modifiedTime: a.updated } });
}

export default async function BlogArticle({ params }: { params: Promise<{ slug: string }> }) {
  const a = getArticle((await params).slug);
  if (!a) notFound();
  const feature = featureForArticle(a.slug);
  const more = related(a, 3);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.description, inLanguage: 'fr-FR',
    datePublished: a.date, dateModified: a.updated, url: abs(`/blog/${a.slug}`), keywords: a.keywords.join(', '),
    author: { '@id': ID.org }, publisher: { '@id': ID.org }, mainEntityOfPage: abs(`/blog/${a.slug}`),
  };
  return (
    <>
      <JsonLd data={a.faq.length ? [ld, faqLd(a.faq)] : ld} />
      <Section narrow className="pt-36 pb-10">
        <Breadcrumbs className="mb-10" items={[{ name: 'Blog', path: '/blog' }, { name: a.title }]} />
        <Note>{a.category.name}</Note>
        <h1 className="display mt-6 text-[40px] sm:text-[58px]">{a.title}</h1>
        <p className="mt-5 text-[18px] leading-relaxed text-muted">{a.description}</p>
        <p className="mt-5 font-mono text-[12px] text-muted"><time dateTime={a.updated}>{frDate(a.updated)}</time> · {a.readingMinutes} min de lecture</p>
      </Section>
      <Section narrow className="pt-0">
        {a.toc.length >= 3 && (
          <details className="toc mb-12 border border-dashed border-garnet-400/60 bg-garnet-50 px-6 py-4" open>
            <summary className="cursor-pointer font-mono text-[12.5px] tracking-wide text-garnet-800 uppercase">Dans cet article</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px]">{a.toc.map((h) => <li key={h.id}><a href={`#${h.id}`} className="hover:text-garnet-600">{h.text}</a></li>)}</ol>
          </details>
        )}
        <article className="article" dangerouslySetInnerHTML={{ __html: a.html }} />
        <div className="sheet-garnet grain mt-14 p-8 sm:p-10">
          <p className="text-[20px] font-medium">{feature ? `${feature.nav}, avec OrfèSync` : 'Essayer OrfèSync'}</p>
          <p className="mt-2 text-white/75">{feature?.pitch ?? 'Le logiciel d’atelier des créatrices de bijoux.'} Essai gratuit, sans carte bancaire.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <CTA href={SIGNUP_URL} variant="light">Essai gratuit</CTA>
            {feature && <Link href={feature.href} className="inline-flex h-11 items-center px-2 font-mono text-[13px] text-white/80 hover:text-white">En savoir plus →</Link>}
          </div>
        </div>
        {more.length > 0 && (
          <div className="mt-14">
            <p className="font-mono text-[12px] tracking-wider text-muted uppercase">À lire aussi</p>
            <ul className="mt-4 border-t border-line">
              {more.map((r) => <li key={r.slug}><Link href={`/blog/${r.slug}`} className="flex items-center justify-between gap-4 border-b border-line py-3.5 text-[15px] hover:text-garnet-600">{r.title}<span className="text-garnet-600">→</span></Link></li>)}
            </ul>
          </div>
        )}
        <Link href="/blog" className="mt-8 inline-block font-mono text-[12.5px] text-muted hover:text-ink">← Tous les articles</Link>
      </Section>
    </>
  );
}
