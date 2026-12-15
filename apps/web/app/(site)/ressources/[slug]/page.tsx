import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { allArticles, frDate, getArticle, isScheduled, neighbours, related } from '@/content';
import { CTA, Note, Section } from '@/components/ui';
import { Breadcrumbs } from '@/components/resources';
import { featureForArticle } from '@/features';
import { ID, JsonLd, SITE_NAME, abs, faqLd, pageMeta } from '@/seo';
import { SIGNUP_URL } from '@/lib';

export const dynamicParams = false;
export const generateStaticParams = () => allArticles().map((a) => ({ slug: a.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = getArticle((await params).slug);
  if (!a) return {};
  return {
    ...pageMeta({
      path: `/ressources/${a.slug}`, title: a.title, description: a.description, type: 'article',
      extra: { publishedTime: a.date, modifiedTime: a.updated, section: a.category.name, tags: a.keywords, authors: [abs('/ressources')], images: [{ url: `/ressources/${a.slug}/og.png`, width: 1200, height: 630, alt: a.title }] },
    }),
    keywords: a.keywords,
    // Titre long : pas de suffixe « · OrfèSync » (il serait tronqué dans les résultats).
    ...(a.title.length > 48 ? { title: { absolute: a.title } } : {}),
  };
}

const EDITORIAL = 'La rédaction OrfèSync';

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = getArticle((await params).slug);
  if (!a) notFound();
  const url = abs(`/ressources/${a.slug}`);
  const { older, newer } = neighbours(a.slug);
  const others = related(a);
  const feature = featureForArticle(a.slug);

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url, headline: a.title, description: a.description,
    image: { '@type': 'ImageObject', url: `${url}/og.png`, width: 1200, height: 630 },
    datePublished: `${a.date}T08:00:00+01:00`, dateModified: `${a.updated}T08:00:00+01:00`,
    inLanguage: 'fr-FR', articleSection: a.category.name, keywords: a.keywords.join(', '), wordCount: a.words,
    timeRequired: `PT${a.readingMinutes}M`,
    author: { '@type': 'Organization', '@id': ID.editorial, name: EDITORIAL, url: abs('/ressources'), parentOrganization: { '@id': ID.org } },
    publisher: { '@id': ID.org },
    isPartOf: { '@id': ID.site },
    about: { '@id': ID.app },
    audience: { '@type': 'Audience', audienceType: 'Créatrices et créateurs de bijoux, bijoutiers' },
  };

  return (
    <>
      <JsonLd data={a.faq.length ? [articleLd, faqLd(a.faq)] : articleLd} />
      <Section narrow className="pt-36 pb-12">
        <Breadcrumbs className="mb-10" items={[{ name: 'Ressources', path: '/ressources' }, { name: a.category.name, path: `/ressources/categorie/${a.category.slug}` }, { name: a.title }]} />
        {isScheduled(a) && <p className="mb-6 inline-block border border-dashed border-amber-500 bg-amber-50 px-3 py-1.5 font-mono text-[12px] text-amber-800">Programmé · publication le {frDate(a.date)} (visible ici car aperçu)</p>}
        <Link href={`/ressources/categorie/${a.category.slug}`} className="block w-fit"><Note>{a.category.name}</Note></Link>
        <h1 className="display mt-6 text-[40px] sm:text-[58px]">{a.title}</h1>
        <p className="mt-5 text-[18px] leading-relaxed text-muted">{a.description}</p>
        <p className="mt-6 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[12px] text-muted">
          <span>Par {EDITORIAL}</span><span aria-hidden>·</span>
          <span>Publié le <time dateTime={a.date}>{frDate(a.date)}</time></span>
          {a.updated !== a.date && <><span aria-hidden>·</span><span>Mis à jour le <time dateTime={a.updated}>{frDate(a.updated)}</time></span></>}
          <span aria-hidden>·</span><span>{a.readingMinutes} min de lecture</span>
        </p>
      </Section>

      <Section narrow className="pt-0">
        {a.toc.length >= 3 && (
          <details className="toc mb-12 border border-dashed border-garnet-400/60 bg-garnet-50 px-6 py-4" open>
            <summary className="cursor-pointer font-mono text-[12.5px] tracking-wide text-garnet-800 uppercase">Sommaire</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[15px]">
              {a.toc.map((h) => <li key={h.id}><a href={`#${h.id}`} className="hover:text-garnet-600">{h.text}</a></li>)}
            </ol>
          </details>
        )}

        <article className="article" dangerouslySetInnerHTML={{ __html: a.html }} />

        <aside className="mt-12 border-l-2 border-garnet-600 bg-garnet-50 px-6 py-5 text-[14.5px] leading-relaxed text-ink/75">
          Les règles citées (registres, seuils, taux, obligations) évoluent et dépendent de votre situation. Cet article donne des repères à la date indiquée ; il ne remplace ni l’avis de l’administration (bureau de garantie, douane, URSSAF, impôts) ni celui de votre expert-comptable.
        </aside>

        <div className="sheet-garnet grain mt-14 p-8 sm:p-10">
          {feature ? (
            <>
              <p className="font-mono text-[12px] tracking-wider text-white/60 uppercase">Dans {SITE_NAME} · {feature.nav}</p>
              <p className="mt-2 text-[20px] font-medium">{feature.pitch}</p>
              <p className="mt-2 text-white/75">Voyez comment c’est fait, écran par écran, ou essayez avec un atelier d’exemple. Essai gratuit, sans carte bancaire.</p>
            </>
          ) : (
            <>
              <p className="text-[20px] font-medium">Le logiciel d’atelier des créatrices de bijoux.</p>
              <p className="mt-2 text-white/75">Matière, fontes, prix au cours, dépôts, salons, factures et livre de police, pour 9 € par mois. Essai gratuit, sans carte bancaire.</p>
            </>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-4">
            {feature ? (
              <>
                <CTA href={feature.href} variant="light">Voir la fonctionnalité</CTA>
                <a href={SIGNUP_URL} className="text-[14px] text-white/80 underline underline-offset-4 hover:text-white">ou commencer l’essai gratuit</a>
              </>
            ) : (
              <>
                <CTA href={SIGNUP_URL} variant="light">Essai gratuit</CTA>
                <Link href="/logiciel-gestion-atelier-bijoux" className="text-[14px] text-white/80 underline underline-offset-4 hover:text-white">Découvrir le logiciel</Link>
              </>
            )}
          </div>
        </div>

        {(older || newer) && (
          <nav aria-label="Articles précédent et suivant" className="mt-14 grid gap-px border border-line bg-line sm:grid-cols-2">
            {older ? <Link href={`/ressources/${older.slug}`} rel="prev" className="bg-white p-6 hover:bg-garnet-50"><span className="font-mono text-[12px] text-muted">← Article précédent</span><span className="mt-2 block font-medium">{older.title}</span></Link> : <span className="bg-white" />}
            {newer ? <Link href={`/ressources/${newer.slug}`} rel="next" className="bg-white p-6 text-right hover:bg-garnet-50"><span className="font-mono text-[12px] text-muted">Article suivant →</span><span className="mt-2 block font-medium">{newer.title}</span></Link> : <span className="bg-white" />}
          </nav>
        )}

        {others.length > 0 && (
          <div className="mt-14">
            <p className="hand mb-4 text-[24px] text-muted">à lire aussi</p>
            <div className="border-t border-dashed border-garnet-400/60">{others.map((o) => <Link key={o.slug} href={`/ressources/${o.slug}`} className="flex items-center justify-between gap-4 border-b border-dashed border-garnet-400/60 py-4 text-[17px] font-medium hover:text-garnet-600">{o.title}<span className="text-garnet-600">→</span></Link>)}</div>
            <Link href={`/ressources/categorie/${a.category.slug}`} className="mt-6 inline-block font-mono text-[12.5px] text-muted hover:text-ink">Tous les guides « {a.category.name} » →</Link>
          </div>
        )}
      </Section>
    </>
  );
}
