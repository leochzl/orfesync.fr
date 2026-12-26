'use client';
/**
 * Scène : bande transparente en haut de chaque page, à travers laquelle on voit la photo fixe du layout
 * (`Backdrop`). Hauteur selon la page : plein écran (accueil), haute (à propos), bande (le reste).
 * Au changement de page, la nouvelle scène part de la hauteur de la précédente et glisse vers la sienne :
 * la photo ne bouge pas, seule la feuille de contenu monte ou descend. Après la transition (transition.tsx), elle
 * part du plein écran et attend que le monogramme se soit effacé. Mouvement réduit : pas d'animation.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { REVEAL, isHolding } from './transition';

export type StageSize = 'full' | 'tall' | 'band';

/** Hauteur de la dernière scène affichée (survit aux navigations côté client). */
let lastHeight: number | null = null;

const DURATION = 1100; // = transition de .cap-stage.is-morphing (theme.css)

export function Stage({ size = 'band', label, children }: { size?: StageSize; label?: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = el.getBoundingClientRect().height;
    const holding = isHolding();
    // Arrivée par la transition : tout était masqué, la photo occupait l'écran entier.
    const from = holding ? window.innerHeight : lastHeight;
    lastHeight = target;

    let timer = 0;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const glide = () => {
      el.style.transition = '';
      el.style.height = `${target}px`;
      timer = window.setTimeout(() => {
        el.style.height = '';
        el.classList.remove('is-morphing');
        lastHeight = el.getBoundingClientRect().height;
      }, DURATION + 50);
    };
    const moves = from !== null && Math.abs(from - target) > 2 && !reduce;
    if (moves) {
      // Hauteur de départ posée sans transition, puis glissement vers la hauteur de la page.
      el.style.transition = 'none';
      el.classList.add('is-morphing');
      el.style.height = `${from}px`;
      void el.offsetHeight;
      if (holding) window.addEventListener(REVEAL, glide, { once: true });
      else glide();
    }

    // Suivre les redimensionnements (rotation, barre d'adresse) hors animation.
    const ro = new ResizeObserver(() => {
      if (!el.classList.contains('is-morphing')) lastHeight = el.getBoundingClientRect().height;
    });
    ro.observe(el);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(REVEAL, glide);
      ro.disconnect();
      // Effet rejoué (StrictMode, page masquée puis réaffichée) : repartir de la hauteur d'origine.
      if (el.classList.contains('is-morphing')) {
        el.style.height = '';
        el.classList.remove('is-morphing');
        lastHeight = from;
      }
    };
  }, []);

  return (
    <div ref={ref} className={`cap-stage cap-stage--${size}`} role={label ? 'region' : undefined} aria-label={label} aria-hidden={children ? undefined : true}>
      {children}
    </div>
  );
}
