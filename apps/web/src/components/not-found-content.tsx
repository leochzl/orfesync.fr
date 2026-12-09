import Link from 'next/link';
import { allArticles } from '@orfesync/help';
import { CTA, Note, Section } from '@/components/ui';

/** 404 du site vitrine : explique, puis propose des chemins utiles (accueil, guides d’aide). */
export function NotFoundContent() {
  const recent = allArticles().slice(0, 4);
  return (
    <Section narrow className="pt-36 pb-28 lg:pt-44">
      <Note rotate={-3}>erreur 404</Note>
      <h1 className="display mt-6 text-[48px] sm:text-[72px]">Cette page s’est <span className="text-garnet-600">égarée.</span></h1>
      <p className="mt-5 max-w-xl text-[18px] leading-relaxed text-ink/65">Le lien est peut-être ancien ou mal recopié. Pas d’inquiétude : tout le reste est bien là.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <CTA href="/">Retour à l’accueil</CTA>
        <CTA href="/aide" variant="ghost">Centre d’aide</CTA>
      </div>
      <p className="hand mt-16 mb-4 text-[24px] text-muted">quelques guides</p>
      <div className="border-t border-dashed border-garnet-400/60">
        {recent.map((a) => <Link key={a.slug} href={`/aide/${a.slug}`} className="flex items-center justify-between gap-4 border-b border-dashed border-garnet-400/60 py-4 text-[17px] font-medium hover:text-garnet-600">{a.title}<span className="text-garnet-600">→</span></Link>)}
      </div>
    </Section>
  );
}
