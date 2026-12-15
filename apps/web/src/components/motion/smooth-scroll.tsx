'use client';
import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import { usePathname } from 'next/navigation';
import { gsap, ScrollTrigger } from './gsap';
import { scrollToId, setLenis, takeQueuedScroll } from './scroll-to';

const HEADER = 72;

/** Lenis (scroll inertiel) synchronisé avec le ticker GSAP / ScrollTrigger. */
export function SmoothScroll() {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);
  const popRef = useRef(false);

  useEffect(() => {
    // Précédent / suivant : on laisse le navigateur restaurer la position.
    const onPop = () => { popRef.current = true; lenisRef.current?.stop(); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const lenis = new Lenis({ duration: 1.2, smoothWheel: true, wheelMultiplier: 1, touchMultiplier: 1.5, anchors: { offset: -HEADER } });
    lenisRef.current = lenis;
    setLenis(lenis);
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    const onRefresh = () => lenis.resize();
    ScrollTrigger.addEventListener('refresh', onRefresh);

    // Clic sur un lien interne vers une autre page : on coupe l'inertie en cours,
    // sinon Lenis termine son animation sur la nouvelle page.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const url = new URL(a.href, location.href);
      if (url.origin === location.origin && url.pathname !== location.pathname) lenis.stop();
    };
    document.addEventListener('click', onClick, true);

    return () => {
      document.removeEventListener('click', onClick, true);
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      gsap.ticker.remove(tick);
      setLenis(null);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // À chaque navigation : position forcée (haut de page, ou ancre si présente), sans inertie résiduelle.
  useEffect(() => {
    const lenis = lenisRef.current;
    if (popRef.current) {
      popRef.current = false;
      lenis?.start();
      const id = requestAnimationFrame(() => { lenis?.resize(); ScrollTrigger.refresh(); });
      return () => cancelAnimationFrame(id);
    }
    const place = () => {
      const el = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
      const y = el ? el.getBoundingClientRect().top + window.scrollY - HEADER : 0;
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
      else window.scrollTo(0, y);
    };
    lenis?.start();
    place();
    const id = requestAnimationFrame(() => { place(); ScrollTrigger.refresh(); });
    // Les polices / la 3D peuvent décaler la mise en page : on recale l'ancre uniquement.
    document.fonts?.ready.then(() => { if (location.hash) place(); ScrollTrigger.refresh(); });
    const t = setTimeout(() => ScrollTrigger.refresh(), 600);
    // Section demandée depuis une autre page (ScrollLink) : défilement animé une fois la page posée.
    const queued = takeQueuedScroll();
    const q = queued ? setTimeout(() => scrollToId(queued), 750) : undefined;
    return () => { cancelAnimationFrame(id); clearTimeout(t); clearTimeout(q); };
  }, [pathname]);

  return null;
}
