import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { allArticles, getArticle, getCategory, neighbours, tableOfContents } from '@orfesync/help';
import { CTA, Note, Section } from '@/components/ui';
import { Breadcrumbs } from '@/components/resources';
import { helpHtml } from '@/help';
import { JsonLd, abs, pageMeta } from '@/seo';
import { SIGNUP_URL } from '@/lib';

export const dynamicParams = false;
export const generateStaticParams = () => allArticles().map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = getArticle((await params).slug);
  if (!a) return {};
  const t = `${a.title} · Aide OrfèSync`;
  return { ...pageMeta({ path: `/aide/${a.slug}`, title: t, description: a.summary }), title: { absolute: t.length > 62 ? a.title : t } };
}

export default async function HelpArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = getArticle((await params).slug);
  if (!a) notFound();
  const cat = getCategory(a.category);
  const toc = tableOfContents(a.body);
  const { prev, next } = neighbours(a.slug);
  const howTo = {
    '@context': 'https://schema.org', '@type': 'TechArticle', headline: a.title, description: a.summary, inLanguage: 'fr-FR',
    dateModified: `${a.updated}T08:00:00+01:00`, url: abs(`/aide/${a.slug}`), timeRequired: `PT${a.minutes}M`, proficiencyLevel: 'Beginner',
  };
  return (
    <>
      <JsonLd data={howTo} />
      <Section narrow className="pt-36 pb-10">
        <Breadcrumbs className="mb-10" items={[{ name: 'Aide', path: '/aide' }, { name: cat.title, path: '/aide' }, { name: a.title }]} />
        <Note>{cat.title}</Note>
        <h1 className="display mt-6 text-[40px] sm:text-[58px]">{a.title}</h1>
        <p className="mt-5 text-[18px] leading-relaxed text-muted">{a.summary}</p>
        <p className="mt-5 font-mono text-[12px] text-muted">{a.minutes} min de lecture · vérifié le {new Date(`${a.updated}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </Section>
      <Section narrow className="pt-0">
        {toc.length >= 3 && (
          <details className="toc mb-12 border border-dashed border-garnet-400/60 bg-garnet-50 px-6 py-4" open>
            <summary className="cursor-pointer font-mono text-[12.5px] tracking-wide text-garnet-800 uppercase">Dans ce guide</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px]">{toc.map((h) => <li key={h.id}><a href={`#${h.id}`} className="hover:text-garnet-600">{h.text}</a></li>)}</ol>
          </details>
        )}
        <article className="article help-article" dangerouslySetInnerHTML={{ __html: helpHtml(a) }} />
        {(prev || next) && (
          <nav aria-label="Guides précédent et suivant" className="mt-14 grid gap-px border border-line bg-line sm:grid-cols-2">
            {prev ? <Link href={`/aide/${prev.slug}`} rel="prev" className="bg-white p-6 hover:bg-garnet-50"><span className="font-mono text-[12px] text-muted">← Précédent</span><span className="mt-2 block font-medium">{prev.title}</span></Link> : <span className="bg-white" />}
            {next ? <Link href={`/aide/${next.slug}`} rel="next" className="bg-white p-6 text-right hover:bg-garnet-50"><span className="font-mono text-[12px] text-muted">Suivant →</span><span className="mt-2 block font-medium">{next.title}</span></Link> : <span className="bg-white" />}
          </nav>
        )}
        <div className="sheet-garnet grain mt-14 p-8 sm:p-10">
          <p className="text-[20px] font-medium">Pas encore sur OrfèSync ?</p>
          <p className="mt-2 text-white/75">Essayez gratuitement : toutes les fonctionnalités, sans carte bancaire, avec un atelier d’exemple pour explorer.</p>
          <div className="mt-6"><CTA href={SIGNUP_URL} variant="light">Essai gratuit</CTA></div>
        </div>
        <Link href="/aide" className="mt-8 inline-block font-mono text-[12.5px] text-muted hover:text-ink">← Tous les guides</Link>
      </Section>
    </>
  );
}
