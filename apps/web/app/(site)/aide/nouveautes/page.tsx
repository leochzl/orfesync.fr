import type { Metadata } from 'next';
import { CHANGELOG } from '@orfesync/help';
import { PageHero } from '@/components/ui';
import { Breadcrumbs } from '@/components/resources';
import { pageMeta } from '@/seo';

export const metadata: Metadata = pageMeta({ path: '/aide/nouveautes', title: 'Nouveautés d’OrfèSync', description: 'Ce qui change dans OrfèSync, mois après mois, expliqué simplement.' });

const frDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export default function Changelog() {
  return (
    <>
      <PageHero eyebrow="nouveautés" title={<>Ce qui <span className="text-garnet-600">change.</span></>} intro="OrfèSync évolue avec les retours des ateliers qui l’utilisent. Voici les dernières améliorations, expliquées simplement." />
      <Breadcrumbs items={[{ name: 'Aide', path: '/aide' }, { name: 'Nouveautés' }]} className="wrap -mt-8 mb-10" />
      <ol className="wrap mb-28 border-t border-dashed border-garnet-400/60 lg:w-[calc(var(--colw)*9)] lg:mx-0">
        {CHANGELOG.map((e) => (
          <li key={`${e.date}-${e.title}`} className="grid gap-2 border-b border-dashed border-garnet-400/60 py-8 sm:grid-cols-[200px_1fr]">
            <p className="font-mono text-[13px] text-muted">{frDate(e.date)}</p>
            <div>
              <h2 className="text-[24px] font-medium tracking-tight">{e.title}</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[16px] text-ink/80">{e.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
