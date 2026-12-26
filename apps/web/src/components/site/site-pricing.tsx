import Link from 'next/link';
import { ArrowUpRight, Check } from '@/components/icons';
import { Note } from '@/components/ui';
import { ScrollLink } from '@/components/scroll-link';
import { cn } from '@/lib';
import { SITE_OFFERS, SOBO_URL } from '@/site-offers';

/**
 * Les deux offres « site » (docs/16_SITE_CONNECTE.md §8), app OrfèSync comprise.
 * `compact` : version pour la page /tarifs (sans l'encart Sobo, liens vers /site-internet).
 */
export function SitePricing({ compact = false }: { compact?: boolean }) {
  return (
    <section id="offres" className="wrap cols scroll-mt-20 gap-y-12 py-24 lg:py-32">
      <div className="col-span-full text-center lg:col-span-8 lg:col-start-3">
        <Note rotate={-3}>{compact ? 'avec votre site' : 'les offres'}</Note>
        <h2 className="display mt-6 text-[42px] sm:text-[64px]">Votre site fait partie <span className="text-garnet-600">d’OrfèSync.</span></h2>
        <p className="mx-auto mt-6 max-w-[620px] text-[18px] leading-relaxed text-ink/70">Un seul abonnement, l’app comprise : votre atelier et votre boutique en ligne avancent ensemble. Relier une boutique existante ne coûte rien de plus ; seule la création d’un site sur mesure se paie au départ.</p>
      </div>
      <div className="col-span-full grid gap-6 md:grid-cols-2 md:gap-0 md:pr-px lg:col-span-10 lg:col-start-2">
        {SITE_OFFERS.map((o) => {
          const dark = 'featured' in o && o.featured;
          return (
            <article key={o.id} className={cn('grain relative flex flex-col px-8 pt-10 pb-9 md:-mr-px', dark ? 'sheet-garnet' : 'sheet')}>
              {dark && <span className="hand absolute -top-5 right-6 rotate-[4deg] bg-white px-3 py-1 text-[20px] text-garnet-600 shadow-sm">tout-en-un !</span>}
              <p className="text-[26px] font-medium tracking-tight">{o.name}</p>
              <p className={cn('mt-2 text-[15px] leading-relaxed', dark ? 'text-white/75' : 'text-ink/65')}>{o.pitch}</p>
              <p className="mt-6"><span className="display text-[64px]">{o.month} €</span><span className={cn('ml-1 text-[16px]', dark ? 'text-white/65' : 'text-muted')}>/ mois</span></p>
              <p className={cn('mt-1 text-[13.5px]', dark ? 'text-white/70' : 'text-muted')}>ou {o.year} € par an, 2 mois offerts · TVA incluse</p>
              <p className={cn('mt-4 inline-flex self-start border px-2.5 py-1 font-mono text-[12px]', dark ? 'border-white/30 text-white' : 'border-garnet-200 bg-garnet-50 text-garnet-800')}>{o.setup}</p>
              <ul className={cn('mt-7 flex-1 text-[14.5px]', dark ? '[&>li]:border-white/25' : '[&>li]:border-garnet-200')}>
                {o.features.map((f) => (
                  <li key={f} className="flex gap-2.5 border-b border-dashed py-2.5"><Check className={cn('mt-0.5 size-4 shrink-0', dark ? 'text-white/80' : 'text-garnet-600')} strokeWidth={1.75} />{f}</li>
                ))}
              </ul>
              <p className={cn('mt-4 text-[12.5px]', dark ? 'text-white/65' : 'text-muted')}>{o.note}</p>
              <div className="mt-7"><ScrollLink to={compact ? 'offres' : 'devis'} href={compact ? '/site-internet' : undefined} cta={dark ? 'light' : 'primary'}>{compact ? 'Découvrir l’offre' : 'Demander un devis'}</ScrollLink></div>
            </article>
          );
        })}
      </div>
      <p className="col-span-full text-center font-mono text-[12px] text-muted">L’app seule reste à 9 € par mois · <Link href="/tarifs" className="underline underline-offset-4 hover:text-garnet-600">voir les tarifs</Link></p>

      {!compact && (
        <aside className="col-span-full mt-6 flex flex-wrap items-center justify-between gap-6 border border-dashed border-garnet-400/60 px-7 py-6 lg:col-span-10 lg:col-start-2">
          <p className="max-w-[640px] text-[15.5px] leading-relaxed text-ink/75">
            <span className="hand mr-2 text-[21px] text-garnet-600">conçu par Sobo</span>
            Les sites OrfèSync sont dessinés et développés par Sobo, l’agence web qui construit aussi l’app : boutiques, réservations, sites synchronisés avec les outils de leurs clients.
          </p>
          <a href={`${SOBO_URL}/realisations`} target="_blank" rel="noopener" className="inline-flex items-center gap-2 font-mono text-[13px] text-garnet-600 hover:text-garnet-800">Voir les réalisations de Sobo <ArrowUpRight className="size-4" strokeWidth={1.5} /></a>
        </aside>
      )}
    </section>
  );
}
