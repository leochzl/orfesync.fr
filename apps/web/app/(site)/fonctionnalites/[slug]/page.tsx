import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { allArticles as helpArticles } from '@orfesync/help';
import { getArticle } from '@/content';
import { JsonLd, breadcrumbLd, pageMeta, webPageLd } from '@/seo';
import { ArrowRight, Check } from '@/components/icons';
import { CTA, H2, Note, PageHero, Section } from '@/components/ui';
import { SceneFrame } from '@/components/scene-frame';
import { FaqFolder } from '@/components/faq';
import { FeatureNav } from '@/components/feature-nav';
import { FEATURE_NAV, FEATURE_PAGES, featureBySlug } from '@/features';
import { SIGNUP_URL } from '@/lib';

export const dynamicParams = false;
export const generateStaticParams = () => FEATURE_PAGES.map((f) => ({ slug: f.slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const f = featureBySlug((await params).slug);
  if (!f) return {};
  return pageMeta({ path: `/fonctionnalites/${f.slug}`, title: f.seo.title, description: f.seo.description });
}

/**
 * Page détaillée d'une fonctionnalité :
 * au quotidien (4 étapes + 3D) → l'écran réel → concrètement → avant / avec → bon à savoir → guides → essayer → les autres → FAQ.
 */
export default async function FeatureDetail({ params }: { params: Promise<{ slug: string }> }) {
  const f = featureBySlug((await params).slug);
  if (!f) notFound();
  const path = `/fonctionnalites/${f.slug}`;
  const i = FEATURE_NAV.findIndex((n) => n.slug === f.slug);
  const prev = FEATURE_NAV[(i - 1 + FEATURE_NAV.length) % FEATURE_NAV.length]!;
  const next = FEATURE_NAV[(i + 1) % FEATURE_NAV.length]!;
  const others = FEATURE_NAV.filter((n) => n.slug !== f.slug);
  const helps = f.guides.map((s) => helpArticles().find((a) => a.slug === s)).filter((a) => !!a);
  const reads = f.articles.map((s) => getArticle(s)).filter((a) => !!a);

  return (
    <>
      <JsonLd data={[webPageLd(path, f.seo.title, f.seo.description), breadcrumbLd([{ name: 'Fonctionnalités', path: '/fonctionnalites' }, { name: f.nav, path }])]} />
      <PageHero eyebrow={f.eyebrow} aside={f.aside} title={<>{f.title} <span className="text-garnet-600">{f.accent}</span></>} intro={f.intro} />
      <FeatureNav current={f.slug} />

      {/* Comment ça se passe : 4 moments du quotidien, atelier 3D collant à droite (≥ 1024 px, comme la vue d'ensemble) */}
      <section className="wrap cols gap-y-10 pt-12 lg:pt-16">
        <div className="col-span-full lg:col-span-5">
          <Note rotate={-2}>au quotidien</Note>
          <h2 className="display mt-5 text-[38px] sm:text-[52px]">Comment ça se passe.</h2>
          <ol className="mt-8 border-t border-dashed border-garnet-400/60">
            {f.steps.map((s, n) => (
              <li key={s.title} className="grid grid-cols-[2.25rem_1fr] gap-x-3 border-b border-dashed border-garnet-400/60 py-6">
                <span className="hand pt-0.5 text-[24px] leading-none text-garnet-600">{n + 1}</span>
                <div>
                  <h3 className="text-[19px] font-medium tracking-tight">{s.title}</h3>
                  <p className="mt-1.5 text-[15.5px] leading-relaxed text-ink/70">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="max-lg:hidden lg:col-span-6 lg:col-start-7">
          <div className="sticky top-[148px]">
            <SceneFrame station={f.station} moment={f.moment} className="h-[min(62vh,640px)] min-h-[420px]">
              <p className="absolute bottom-5 left-5 bg-white/90 px-3 py-1.5 font-mono text-[12px] text-garnet-800">{String(i + 1).padStart(2, '0')} / {String(FEATURE_NAV.length).padStart(2, '0')} · {f.nav}</p>
            </SceneFrame>
          </div>
        </div>
      </section>

      {/* L'écran réel : la première capture en grand, les autres côte à côte */}
      {f.shots.length > 0 && (
        <Section className="pb-0">
          <Note rotate={-2}>dans l’application</Note>
          <h2 className="display mt-5 mb-10 text-[38px] sm:text-[52px]">L’écran, tel que vous l’aurez.</h2>
          {f.shots.every((s) => s.h > s.w) ? (
            // captures de téléphone : côte à côte, dans un cadre d'iPhone
            <div className="grid items-start gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {f.shots.map((s) => (
                <figure key={s.src} className="m-0 mx-auto w-full max-w-[340px]">
                  <div className="rounded-[44px] bg-ink p-[9px] shadow-[0_40px_70px_-40px_oklch(0.36_0.12_20/0.6)]">
                    <img src={s.src} alt={s.alt} width={s.w} height={s.h} loading="lazy" decoding="async" className="block h-auto w-full rounded-[36px]" />
                  </div>
                  <figcaption className="mt-4 text-center text-[14px] text-muted">{s.caption}</figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="grid items-start gap-x-8 gap-y-12 md:grid-cols-2">
              {f.shots.map((s, n) => (
                <figure key={s.src} className={n === 0 || f.shots.length === 2 || (n === f.shots.length - 1 && n % 2 === 1) ? 'm-0 md:col-span-2' : 'm-0'}>
                  <div className="border border-line bg-white shadow-[0_30px_60px_-40px_oklch(0.36_0.12_20/0.45)]">
                    <div aria-hidden className="flex items-center gap-1.5 border-b border-line px-3 py-2"><span className="size-2 rounded-full bg-ink/15" /><span className="size-2 rounded-full bg-ink/15" /><span className="size-2 rounded-full bg-ink/15" /></div>
                    <img src={s.src} alt={s.alt} width={s.w} height={s.h} loading="lazy" decoding="async" className="block h-auto w-full" />
                  </div>
                  <figcaption className="mt-3 text-[14px] text-muted">{s.caption}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </Section>
      )}

      {/* Ce que fait OrfèSync */}
      <Section>
        <Note rotate={-3}>concrètement</Note>
        <H2 className="mt-5 mb-10 lg:w-[calc(var(--colw)*9)]">{f.sectionsTitle}</H2>
        <div className="grid border-t border-r border-line md:grid-cols-2 lg:grid-cols-3">
          {f.sections.map((s, n) => (
            <div key={s.title} className="flex flex-col border-b border-l border-line bg-white p-8">
              <span className="hand text-[20px] text-muted">{n + 1}</span>
              <h3 className="mt-6 text-[21px] font-medium tracking-tight">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/65">{s.text}</p>
              {s.items && (
                <ul className="mt-4 space-y-1.5">
                  {s.items.map((it) => <li key={it} className="flex gap-2 text-[14px] text-ink/75"><Check className="mt-0.5 size-3.5 shrink-0 text-garnet-600" strokeWidth={2} />{it}</li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Section>

      {/* Avant / avec OrfèSync */}
      <Section className="pt-0">
        <Note rotate={-3}>ce qui change</Note>
        <H2 className="mt-5 mb-10">Avant. <span className="text-garnet-600">Avec OrfèSync.</span></H2>
        <div className="border-t border-line">
          <div className="hidden grid-cols-2 gap-8 border-b border-line py-3 font-mono text-[12px] tracking-wider uppercase md:grid">
            <span className="text-muted">Avant</span><span className="text-garnet-600">Avec OrfèSync</span>
          </div>
          {f.before.map(([a, b]) => (
            <div key={a} className="grid gap-2 border-b border-line py-5 md:grid-cols-2 md:gap-8">
              <p className="text-[15px] leading-relaxed text-ink/50 line-through decoration-ink/20"><span className="mr-2 font-mono text-[11px] tracking-wider text-muted uppercase no-underline md:hidden">avant</span>{a}</p>
              <p className="flex gap-2.5 text-[15px] leading-relaxed text-ink"><Check className="mt-1 size-4 shrink-0 text-garnet-600" strokeWidth={2} />{b}</p>
            </div>
          ))}
        </div>
        {f.goodToKnow && (
          <aside className="mt-10 border-l-2 border-garnet-600 bg-garnet-50 px-6 py-5">
            <p className="font-mono text-[12px] tracking-wider text-garnet-800 uppercase">Bon à savoir</p>
            <p className="mt-2 text-[15px] leading-relaxed text-ink/75">{f.goodToKnow}</p>
          </aside>
        )}
        {f.seeAlso && (
          <Link href={f.seeAlso.href} className="group mt-6 flex items-center justify-between gap-6 border border-line bg-white px-6 py-5 transition-colors hover:bg-garnet-50">
            <span>
              <span className="block font-mono text-[12px] tracking-wider text-garnet-800 uppercase">À voir aussi · {f.seeAlso.label}</span>
              <span className="mt-1.5 block text-[15px] leading-relaxed text-ink/75">{f.seeAlso.text}</span>
            </span>
            <ArrowRight className="size-5 shrink-0 text-garnet-600 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
          </Link>
        )}
      </Section>

      {/* Pour aller plus loin */}
      {(helps.length > 0 || reads.length > 0) && (
        <Section className="pt-0">
          <div className="grid gap-10 md:grid-cols-2">
            {helps.length > 0 && (
              <div>
                <p className="font-mono text-[12px] tracking-wider text-muted uppercase">Les guides pas à pas</p>
                <ul className="mt-4 border-t border-line">
                  {helps.map((h) => (
                    <li key={h.slug}><Link href={`/aide/${h.slug}`} className="group flex items-center justify-between gap-4 border-b border-line py-3.5 text-[15px] hover:text-garnet-600">{h.title}<ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-garnet-600" strokeWidth={1.5} /></Link></li>
                  ))}
                </ul>
              </div>
            )}
            {reads.length > 0 && (
              <div>
                <p className="font-mono text-[12px] tracking-wider text-muted uppercase">À lire sur le sujet</p>
                <ul className="mt-4 border-t border-line">
                  {reads.map((r) => (
                    <li key={r.slug}><Link href={`/ressources/${r.slug}`} className="group flex items-center justify-between gap-4 border-b border-line py-3.5 text-[15px] hover:text-garnet-600">{r.title}<ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-garnet-600" strokeWidth={1.5} /></Link></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Section>
      )}

      {/* Essayer : en fin de lecture, sans pression */}
      <Section className="pt-0">
        <div className="grain border border-garnet-400/40 bg-garnet-50 px-6 py-10 sm:px-10 lg:flex lg:items-end lg:justify-between lg:gap-10">
          <div className="lg:w-[60%]">
            <Note rotate={-2}>le plus simple</Note>
            <p className="display mt-4 text-[32px] sm:text-[44px]">Voyez-le avec un atelier d’exemple.</p>
            <p className="mt-4 text-[16px] leading-relaxed text-ink/70">Tout essayer avec un atelier fictif, puis avec votre vraie matière. Sans carte bancaire, et vos données restent les vôtres.</p>
          </div>
          <div className="mt-8 flex flex-col items-start gap-4 lg:mt-0 lg:items-end">
            <CTA href={SIGNUP_URL}>Commencer l’essai gratuit</CTA>
            <Link href="/tarifs" className="text-[14px] text-muted underline-offset-4 hover:text-garnet-600 hover:underline">9 € par mois, tout inclus</Link>
          </div>
        </div>
      </Section>

      {/* Précédente / suivante, puis toutes les autres */}
      <Section className="pt-0">
        <div className="grid gap-px border border-line bg-line sm:grid-cols-2">
          <Link href={prev.href} className="group bg-white p-6 transition-colors hover:bg-garnet-50">
            <p className="font-mono text-[12px] tracking-wide text-muted">← précédente</p>
            <p className="mt-2 text-[20px] font-medium tracking-tight group-hover:text-garnet-800">{prev.nav}</p>
          </Link>
          <Link href={next.href} className="group bg-white p-6 text-right transition-colors hover:bg-garnet-50">
            <p className="font-mono text-[12px] tracking-wide text-muted">suivante →</p>
            <p className="mt-2 text-[20px] font-medium tracking-tight group-hover:text-garnet-800">{next.nav}</p>
          </Link>
        </div>
        <Note rotate={-3} className="mt-20">et aussi</Note>
        <H2 className="mt-5 mb-10">Les autres fonctionnalités.</H2>
        <div className="grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {others.map((o) => (
            <Link key={o.slug} href={o.href} className="group flex flex-col bg-white p-6 transition-colors hover:bg-garnet-50">
              <p className="font-mono text-[12px] tracking-wide text-garnet-600 uppercase">{o.nav}</p>
              <p className="mt-2 text-[16px] leading-snug font-medium tracking-tight group-hover:text-garnet-800">{o.pitch}</p>
            </Link>
          ))}
        </div>
      </Section>

      {f.faq.length > 0 && <FaqFolder tab={f.nav} items={f.faq} />}
    </>
  );
}
