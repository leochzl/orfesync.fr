'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { FEATURE_NAV } from '@/features';
import { cn } from '@/lib';

/**
 * Sous-navigation des fonctionnalités : une barre flottante, collée sous l'en-tête, sans trait pleine largeur.
 * Un clic mène à la page détaillée ; sur téléphone, la barre défile et se cale sur l'élément en cours.
 */
export function FeatureNav({ current }: { /** slug de la page ouverte ; absent sur la vue d'ensemble */ current?: string }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = bar.current, el = b?.querySelector<HTMLElement>('[aria-current="page"]');
    // ne défile que si l'élément en cours est hors de vue (téléphone)
    if (b && el && el.offsetLeft + el.offsetWidth > b.clientWidth) b.scrollLeft = el.offsetLeft - b.clientWidth / 2 + el.offsetWidth / 2;
  }, [current]);

  const chip = (on: boolean) =>
    cn('group flex shrink-0 items-baseline gap-1.5 px-3 py-2 font-mono text-[12.5px] whitespace-nowrap transition-colors', on ? 'bg-garnet-600 text-white' : 'text-ink/70 hover:bg-garnet-50 hover:text-garnet-800');

  return (
    <nav aria-label="Fonctionnalités" className="pointer-events-none sticky top-[84px] z-40">
      <div className="wrap">
        <div ref={bar} className="no-scrollbar pointer-events-auto flex w-full items-center justify-between gap-0.5 overflow-x-auto border border-[oklch(0.36_0.12_20/0.12)] bg-white/90 p-1 shadow-[0_12px_32px_-18px_oklch(0.36_0.12_20/0.45)] backdrop-blur">
          <Link href="/fonctionnalites" aria-current={current ? undefined : 'page'} className={chip(!current)}>
            Vue d’ensemble
          </Link>
          {FEATURE_NAV.map((f, i) => {
            const on = f.slug === current;
            return (
              <Link key={f.slug} href={f.href} aria-current={on ? 'page' : undefined} className={chip(on)}>
                <span className={cn('hand text-[15px]', on ? 'text-white/70' : 'text-muted group-hover:text-garnet-600')}>{i + 1}</span>
                {f.short}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
