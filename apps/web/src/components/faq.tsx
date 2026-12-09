'use client';
import { useRef, useState } from 'react';
import { ChevronDown } from '@/components/icons';
import { Note } from '@/components/ui';
import { MOTION, gsap, useGSAP } from '@/components/motion/gsap';
import { cn } from '@/lib';
import { JsonLd, faqLd } from '@/seo';

/** Liste de questions : séparateurs pointillés, petit carré grenat, ouverture animée. */
export function Faq({ items, dark }: { items: [string, React.ReactNode][]; dark?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className={cn('border-t border-dashed', dark ? 'border-white/30' : 'border-garnet-400/60')}>
      {items.map(([q, a], i) => {
        const on = open === i;
        return (
          <div key={q} className={cn('border-b border-dashed', dark ? 'border-white/30' : 'border-garnet-400/60')}>
            <button onClick={() => setOpen(on ? null : i)} aria-expanded={on} className="flex w-full items-center justify-between gap-6 py-5 text-left text-[17px] font-medium tracking-tight sm:text-[19px]">
              {q}
              <span className={cn('grid size-7 shrink-0 place-items-center border transition-colors', on ? 'border-garnet-600 bg-garnet-600 text-white' : 'border-garnet-200 bg-white text-garnet-600')}>
                <ChevronDown className={cn('size-4 transition-transform duration-500', on && 'rotate-180')} strokeWidth={1.75} />
              </span>
            </button>
            <div className={cn('grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(.2,.8,.2,1)]', on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
              <div className="overflow-hidden">
                <div className={cn('max-w-2xl pb-6 text-[15.5px] leading-relaxed', dark ? 'text-white/75' : 'text-ink/65')}>{a}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** FAQ façon illoca : une chemise cartonnée à onglet qui glisse par-dessus la page. */
export function FaqFolder({ items, title = 'Questions fréquentes', note = 'besoin d’aide ?', tab = 'FAQ' }: { items: [string, React.ReactNode][]; title?: string; note?: string; tab?: string }) {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      gsap.from('.folder', { y: 140, rotation: -2.5, transformOrigin: 'left bottom', ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'top 20%', scrub: true } });
    });
  }, { scope: root });

  return (
    <section ref={root} id="faq" className="relative pt-10">
      {/* Données structurées FAQPage : seulement les réponses en texte simple. */}
      {items.some(([, a]) => typeof a === 'string') && <JsonLd data={faqLd(items.filter(([, a]) => typeof a === 'string').map(([q, a]) => ({ q, a: a as string })))} />}
      <div className="folder relative">
        {/* onglet */}
        <div className="relative ml-[var(--edge)] h-11 w-44">
          <svg viewBox="0 0 176 44" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <path d="M0 44 C 14 44 14 4 32 2 L 144 2 C 162 4 162 44 176 44 Z" fill="var(--garnet-100)" stroke="oklch(0.85 0.06 20)" />
          </svg>
          <span className="relative grid h-full place-items-center pt-1 font-mono text-[12px] tracking-wider text-garnet-800 uppercase">{tab}</span>
        </div>
        <div className="grain -mt-px border border-[oklch(0.85_0.06_20)] bg-garnet-100 shadow-[0_-20px_60px_-40px_oklch(0.36_0.12_20/0.35)]">
          <div className="wrap cols gap-y-12 py-20 lg:py-32">
            <div className="col-span-full lg:sticky lg:top-32 lg:col-span-5 lg:self-start">
              <Note rotate={-3} className="text-ink/70">{note}</Note>
              <h2 className="display mt-6 text-[48px] sm:text-[72px]">{title}</h2>
            </div>
            <div className="col-span-full lg:col-span-7 lg:col-start-6"><Faq items={items} /></div>
          </div>
        </div>
      </div>
    </section>
  );
}
