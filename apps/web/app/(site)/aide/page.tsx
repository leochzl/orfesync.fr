import type { Metadata } from 'next';
import Link from 'next/link';
import { CATEGORIES, CHANGELOG, allArticles, articlesIn } from '@orfesync/help';
import { CTA, PageHero, Section } from '@/components/ui';
import { Breadcrumbs } from '@/components/resources';
import { HelpSearch } from '@/components/help-search';
import { HELP_DESCRIPTION, HELP_TITLE } from '@/help';
import { pageMeta } from '@/seo';
import { APP_URL } from '@/lib';

export const metadata: Metadata = pageMeta({ path: '/aide', title: HELP_TITLE, description: HELP_DESCRIPTION });

/** Centre d'aide public : mêmes guides que dans l'app (package @orfesync/help). */
export default function Help() {
  const items = allArticles().map(({ slug, title, summary, keywords, category }) => ({ slug, title, summary, keywords, category }));
  const latest = CHANGELOG[0];
  return (
    <>
      <PageHero eyebrow="centre d’aide" aside="pas à pas" title={<>Comment ça <span className="text-garnet-600">marche ?</span></>} intro="Des guides courts, écrits pour les créatrices et créateurs de bijoux : de la première heure au livre de police. Les mêmes que dans l’app, à lire avant de vous lancer." />
      <Breadcrumbs items={[{ name: 'Aide' }]} className="wrap -mt-8 mb-6" />
      <div className="wrap mb-16 lg:w-[calc(var(--colw)*8)] lg:mx-0"><HelpSearch items={items} /></div>

      <section className="wrap mb-24 grid gap-px border border-line bg-line md:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((c) => {
          const list = articlesIn(c.id);
          if (!list.length) return null;
          return (
            <div key={c.id} id={c.id} className="scroll-mt-28 bg-white p-7">
              <h2 className="text-[22px] font-medium tracking-tight">{c.title}</h2>
              <p className="mt-1 text-[14.5px] text-muted">{c.description}</p>
              <ul className="mt-5 border-t border-dashed border-garnet-400/60">
                {list.map((a) => <li key={a.slug}><Link href={`/aide/${a.slug}`} className="flex items-center justify-between gap-3 border-b border-dashed border-garnet-400/60 py-3 text-[15.5px] hover:text-garnet-600">{a.title}<span className="text-garnet-600">→</span></Link></li>)}
              </ul>
            </div>
          );
        })}
      </section>

      <Section className="pt-0">
        <div className="grid gap-px border border-line bg-line lg:grid-cols-2">
          <div className="bg-white p-8 sm:p-10">
            <p className="hand text-[24px] text-garnet-600">vous êtes client·e ?</p>
            <p className="mt-3 text-[20px] font-medium">Écrivez-nous depuis l’app.</p>
            <p className="mt-2 text-muted">Menu <strong>Aide</strong> › <strong>Écrire à l’équipe</strong> : signalez un problème, posez une question ou proposez une idée. La réponse arrive dans l’app et par e-mail.</p>
            <div className="mt-6"><CTA href={`${APP_URL}/aide`}>Ouvrir l’aide dans l’app</CTA></div>
          </div>
          <div className="bg-white p-8 sm:p-10">
            <p className="hand text-[24px] text-garnet-600">quoi de neuf ?</p>
            {latest && <><p className="mt-3 text-[20px] font-medium">{latest.title}</p><p className="mt-2 text-muted">{latest.items[0]}</p></>}
            <Link href="/aide/nouveautes" className="mt-6 inline-block font-mono text-[13px] text-garnet-600 hover:text-ink">Toutes les nouveautés →</Link>
          </div>
        </div>
      </Section>
    </>
  );
}
