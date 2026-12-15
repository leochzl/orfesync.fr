'use client';
import type Lenis from 'lenis';

/**
 * Défilement animé vers une section, sans ancre dans l'URL (choix de Léo, 2026-12-15 : pas de « #… »).
 * Même page : Lenis fait défiler en douceur. Autre page : la cible est mise de côté, la page change,
 * puis SmoothScroll fait défiler à l'arrivée.
 */
let lenis: Lenis | null = null;
export const setLenis = (l: Lenis | null) => { lenis = l; };

const KEY = 'orfesync:scroll-to';
const HEADER = 72;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return false;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (lenis && !reduced) {
    const dist = Math.abs(el.getBoundingClientRect().top);
    lenis.scrollTo(el, { offset: -HEADER, duration: Math.min(2.4, 0.9 + dist / 4000), easing: ease });
  } else {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - HEADER, behavior: reduced ? 'auto' : 'smooth' });
  }
  return true;
}
export const queueScroll = (id: string) => { try { sessionStorage.setItem(KEY, id); } catch { /* navigation privée */ } };
export function takeQueuedScroll() {
  try { const id = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return id; } catch { return null; }
}
