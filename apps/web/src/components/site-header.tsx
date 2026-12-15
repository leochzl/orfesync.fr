'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight } from '@/components/icons';
import { APP_URL, SIGNUP_URL, cn } from '@/lib';
import { Logo } from './logo';

const NAV = [
  ['/fonctionnalites', 'Fonctionnalités'],
  ['/vos-donnees', 'Vos données'],
  ['/site-internet', 'Votre site internet'],
  ['/tarifs', 'Tarifs'],
  ['/ressources', 'Ressources'],
  ['/aide', 'Aide'],
] as const;

/** Bouton « Se connecter » vers l'app (app.orfesync.fr/login). */
const SHOW_LOGIN = true;

/** Header : logo à gauche, nav centrée (grille 1fr/auto/1fr), 2 boutons à droite. Transparent, puis blanc ligné au scroll. */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const solid = scrolled || open;

  return (
    <header className={cn('fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-500', solid ? 'rules border-line bg-white shadow-[0_10px_30px_-24px_oklch(0.36_0.12_20/0.5)]' : 'border-transparent bg-transparent')}>
      <div className="wrap flex h-[72px] items-center gap-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" aria-label="OrfèSync, accueil" className="shrink-0 justify-self-start"><Logo /></Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {NAV.map(([href, label]) => {
            const on = pathname.startsWith(href);
            return (
              <Link key={href} href={href} className={cn('relative px-3.5 py-2 text-[14.5px] transition-colors', on ? 'text-garnet-600' : 'text-ink/70 hover:text-ink')}>
                {label}
                <span className={cn('absolute inset-x-3.5 -bottom-0.5 h-px origin-left bg-garnet-600 transition-transform duration-500', on ? 'scale-x-100' : 'scale-x-0')} />
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2 justify-self-end lg:ml-0">
          {SHOW_LOGIN && <a href={`${APP_URL}/login`} className="hidden h-10 items-center border border-ink/15 bg-white px-4 text-[14px] text-ink transition-colors hover:border-ink/35 sm:inline-flex">Se connecter</a>}
          <a href={SIGNUP_URL} className="group hidden h-10 items-center gap-2.5 border border-garnet-800/40 bg-garnet-600 pr-4 pl-1 text-[14px] text-white transition-colors hover:bg-garnet-800 sm:inline-flex">
            <span className="grid size-8 place-items-center bg-white/15"><ArrowRight className="size-4" strokeWidth={1.5} /></span>
            <span className="roll"><span>Essai gratuit</span><span aria-hidden>Essai gratuit</span></span>
          </a>
          <button onClick={() => setOpen(!open)} className="h-10 border border-ink/15 bg-white px-3.5 text-[14px] lg:hidden" aria-expanded={open}>{open ? 'Fermer' : 'Menu'}</button>
        </div>
      </div>

      {/* Menu mobile */}
      <div className={cn('grid border-t transition-[grid-template-rows,opacity] duration-500 lg:hidden', open ? 'grid-rows-[1fr] border-line opacity-100' : 'pointer-events-none grid-rows-[0fr] border-transparent opacity-0')}>
        <div className="overflow-hidden">
          <nav className="wrap dashed-y py-3">
            {NAV.map(([href, label], i) => (
              <Link key={href} href={href} className="flex items-baseline gap-4 py-4">
                <span className="hand text-[18px] text-muted">{i + 1}</span>
                <span className="display text-[34px]">{label}</span>
              </Link>
            ))}
            {SHOW_LOGIN && <a href={`${APP_URL}/login`} className="flex items-baseline gap-4 py-4"><span className="hand text-[18px] text-muted">→</span><span className="display text-[34px]">Se connecter</span></a>}
          </nav>
          <div className="wrap pb-5"><a href={SIGNUP_URL} className="flex h-12 items-center justify-center bg-garnet-600 text-[14px] text-white">Essai gratuit, sans carte bancaire</a></div>
        </div>
      </div>
    </header>
  );
}
