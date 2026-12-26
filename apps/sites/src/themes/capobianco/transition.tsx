'use client';
/**
 * Transition entre pages. Au clic sur un lien interne (ou retour arrière) : en-tête, contenu et pied s'effacent,
 * il ne reste que la photo de fond en plein écran et le monogramme de l'atelier au centre. Quand la
 * nouvelle page est prête (et au plus tôt après une courte pause), le monogramme s'efface, puis l'en-tête et le
 * contenu reviennent ; la scène de la page part du plein écran et glisse vers sa hauteur (stage.tsx).
 * Mouvement réduit : navigation normale, sans voile.
 */
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

/** La page en cours d'affichage attend le signal de révélation (lu par la scène). */
export const REVEAL = 'cap:reveal';
export const isHolding = () => typeof document !== 'undefined' && document.documentElement.classList.contains('cap-out');

const MIN_HOLD = 400; // durée minimale du voile : le fondu de sortie (0,36 s, theme.css) va à son terme
const MARK_OUT = 90; // effacement du monogramme avant le retour du contenu
const SAFETY = 9000; // navigation bloquée : on rend la main

export function PageTransition({ mark }: { mark: ReactNode }) {
  const pathname = usePathname();
  const startedAt = useRef<number | null>(null);
  const timers = useRef<number[]>([]);
  const route = pathname;
  const lastRoute = useRef(route);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const reveal = () => {
    const html = document.documentElement;
    html.classList.add('cap-mark-off');
    timers.current.push(window.setTimeout(() => {
      html.classList.remove('cap-out', 'cap-mark-off');
      startedAt.current = null;
      window.dispatchEvent(new Event(REVEAL));
    }, MARK_OUT));
  };

  useEffect(() => {
    const html = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = () => {
      if (reduce.matches || startedAt.current !== null) return;
      clearTimers();
      startedAt.current = Date.now();
      html.classList.remove('cap-mark-off');
      html.classList.add('cap-out');
      timers.current.push(window.setTimeout(reveal, SAFETY));
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target && a.target !== '_self' || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return; // même page (ancre, filtre) : pas de voile
      start();
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', start);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', start);
      clearTimers();
      html.classList.remove('cap-out', 'cap-mark-off');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Nouvelle page affichée (encore masquée) : attendre la pause minimale, puis révéler.
  useEffect(() => {
    if (route === lastRoute.current) return;
    lastRoute.current = route;
    if (startedAt.current === null) return;
    clearTimers();
    const wait = Math.max(0, MIN_HOLD - (Date.now() - startedAt.current));
    timers.current.push(window.setTimeout(reveal, wait));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  return <div className="cap-transit" aria-hidden="true">{mark}</div>;
}
