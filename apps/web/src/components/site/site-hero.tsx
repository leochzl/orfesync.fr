'use client';
import { useEffect, useRef } from 'react';
import { Note } from '@/components/ui';
import { ScrollLink } from '@/components/scroll-link';
import { Draw } from '@/components/draw';
import { ScrollTrigger, gsap } from '@/components/motion/gsap';
import type { SiteScene } from '@/components/three/site-scene';

/**
 * Repères en phase avec SITE_BEATS (site-scene.ts) : vol de la carte 0.15 → 0.40, vente 0.47 → 0.70.
 * Chaque légende tient environ un écran de défilement ; la 3e reste jusqu'au rideau, puis remonte et s'efface.
 */
const CAPTIONS = [
  { from: 0.11, to: 0.45, note: 'publiez dans l’app', title: 'Une nouvelle bague ? Un clic.', text: 'Photos, prix au cours du jour, pièce disponible : la fiche part de votre atelier OrfèSync et se pose sur votre site.' },
  { from: 0.45, to: 0.76, note: 'vendu en ligne', title: 'La cliente commande. Tout suit.', text: 'La vente revient dans OrfèSync : stock, recettes, livre de police et fiche cliente, sans rien ressaisir.' },
  { from: 0.76, to: Infinity, note: 'à jour, partout', title: 'Votre site dit toujours vrai.', text: 'Il n’affiche que les pièces réellement disponibles, à l’atelier comme en ligne.' },
];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const sm = (v: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(v));

/** Durée des fondus d'une légende, en progression. */
const FADE = 0.06;

/**
 * Héros plein écran : la scène 3D reste épinglée pendant 3,4 écrans de défilement (les 3 temps),
 * puis la suite de la page monte par-dessus comme un rideau (marge basse de -100 svh) ;
 * la scène ne se décroche qu'une fois entièrement recouverte, sous le header.
 */
export function SiteHero() {
  const root = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const caps = useRef<(HTMLDivElement | null)[]>([]);
  const dots = useRef<(HTMLSpanElement | null)[]>([]);
  const rail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let scene: SiteScene | null = null;
    let disposed = false;
    let p = 0; // progression réelle (scroll)
    let c = -1; // progression affichée, lissée : un scroll rapide fait quand même passer chaque légende
    let q = 0; // rideau : 0 quand il commence à monter, 1 quand il recouvre tout
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const apply = () => {
      const e = sm(c / 0.1);
      if (title.current) {
        title.current.style.opacity = String(1 - e);
        title.current.style.transform = `translate3d(0, ${-e * 60}px, 0)`;
        title.current.style.visibility = e > 0.99 ? 'hidden' : 'visible';
      }
      if (hint.current) hint.current.style.opacity = String(1 - sm(c / 0.05));
      // rideau : la dernière légende et les points remontent plus vite que la page et s'effacent
      const lift = reduced ? 0 : q * 160, fadeOut = 1 - sm(q / 0.5);
      CAPTIONS.forEach((cap, i) => {
        const el = caps.current[i];
        if (!el) return;
        const inn = sm((c - cap.from) / FADE), out = sm((c - (cap.to - FADE)) / FADE);
        const o = inn * (1 - out) * fadeOut;
        el.style.opacity = String(o);
        el.style.transform = `translate3d(0, ${(1 - inn) * 36 - out * 36 - lift}px, 0)`;
        el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
        const d = dots.current[i];
        if (d) d.dataset.on = String(c >= cap.from);
      });
      if (rail.current) rail.current.style.opacity = String(fadeOut);
    };

    // lissage de la progression des textes (même esprit que la caméra de la scène)
    const tick = (_t: number, dtMs: number) => {
      const target = p;
      if (c < 0 || reduced) c = target;
      else c += (target - c) * (1 - Math.pow(1 - 0.09, (dtMs / 1000) * 60));
      if (Math.abs(target - c) < 0.0005) c = target;
      apply();
    };
    gsap.ticker.add(tick);

    // la progression s'arrête quand le rideau commence à monter (dernier écran de la piste)
    const track = () => Math.max(1, (root.current?.offsetHeight ?? 0) - 2 * (frame.current?.clientHeight || window.innerHeight));
    const st = ScrollTrigger.create({
      trigger: root.current,
      start: 'top top',
      end: () => `+=${track()}`,
      invalidateOnRefresh: true,
      onUpdate: (s) => { p = s.progress; scene?.setProgress(p); },
    });
    p = st.progress;
    // rideau : du début de sa montée jusqu'au décrochage de la scène
    const curtain = ScrollTrigger.create({
      trigger: root.current,
      start: () => `top+=${track()} top`,
      end: 'bottom bottom',
      invalidateOnRefresh: true,
      onUpdate: (s) => { q = s.progress; },
    });
    q = curtain.progress;

    const size = () => { if (frame.current) scene?.resize(frame.current.clientWidth, frame.current.clientHeight); };
    const ro = new ResizeObserver(size);
    if (frame.current) ro.observe(frame.current);
    const onPointer = (e: PointerEvent) => e.pointerType === 'mouse' && scene?.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    window.addEventListener('pointermove', onPointer, { passive: true });

    let io: IntersectionObserver | null = null;
    (async () => {
      await document.fonts?.ready;
      const { createSiteScene } = await import('@/components/three/site-scene');
      if (disposed || !canvas.current) return;
      try { scene = createSiteScene(canvas.current); } catch { return; } // pas de WebGL : fond papier et textes seuls
      canvas.current.addEventListener('webglcontextlost', (e) => e.preventDefault());
      size();
      scene.jump(p);
      io = new IntersectionObserver(([en]) => (en?.isIntersecting ? scene?.start() : scene?.stop()));
      io.observe(root.current!);
      frame.current?.classList.add('is-ready');
    })();

    return () => {
      disposed = true;
      st.kill();
      curtain.kill();
      gsap.ticker.remove(tick);
      io?.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      scene?.dispose();
    };
  }, []);

  return (
    <section ref={root} className="relative mb-[-100svh] h-[540svh]" aria-label="Votre site, relié à votre atelier">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div ref={frame} className="group/frame absolute inset-0 bg-[#f6f1ea]">
          <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-1000 group-[.is-ready]/frame:opacity-100" />
          <div className="grain pointer-events-none absolute inset-0" />
          {/* voile clair derrière les textes du bas */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-gradient-to-t from-[#f6f1ea] via-[#f6f1ea]/70 to-transparent" />
        </div>

        <div ref={title} className="absolute inset-x-0 bottom-0 pb-10 will-change-transform sm:pb-14">
          <div className="wrap relative">
            <Note rotate={-4}>dès 19 € par mois, app comprise</Note>
            <h1 className="display mt-5 text-[46px] sm:text-[80px] lg:text-[104px]">
              Votre site,<br /><span className="relative text-garnet-600">relié à votre atelier.<Draw className="absolute -bottom-2 left-0 h-3 w-full text-gold" d="M2 6 C 50 2, 120 9, 198 3" /></span>
            </h1>
            <div className="mt-7 flex flex-wrap items-end justify-between gap-6">
              <p className="max-w-[560px] text-[17px] leading-relaxed text-ink/70 sm:text-[18px]">
                Nous créons le site de votre atelier, ou relions votre boutique Squarespace, Shopify ou WooCommerce à OrfèSync : vos bijoux, vos photos, vos prix et vos pièces disponibles s’y mettent à jour tout seuls.
              </p>
              <div className="flex flex-wrap gap-3">
                <ScrollLink to="devis" cta="primary">Demander un devis</ScrollLink>
                <ScrollLink to="offres" cta="ghost">Voir les offres</ScrollLink>
              </div>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 pb-8 sm:pb-12">
          <div className="wrap relative min-h-[220px]">
            {CAPTIONS.map((c, i) => (
              <div key={c.title} ref={(el) => { caps.current[i] = el; }} className="invisible absolute bottom-0 left-0 max-w-[480px] opacity-0">
                <Note num={i + 1} rotate={-2}>{c.note}</Note>
                <h2 className="display mt-4 text-[36px] sm:text-[52px]">{c.title}</h2>
                <p className="mt-3 text-[16px] leading-relaxed text-ink/70 sm:text-[17px]">{c.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div ref={rail} className="pointer-events-none absolute top-1/2 right-[max(16px,calc(var(--edge)-28px))] flex -translate-y-1/2 flex-col gap-3 max-sm:hidden" aria-hidden>
          {CAPTIONS.map((c, i) => (
            <span key={c.title} ref={(el) => { dots.current[i] = el; }} className="size-2.5 rounded-full border border-garnet-600 transition-colors duration-300 data-[on=true]:bg-garnet-600" />
          ))}
        </div>

        <div ref={hint} className="pointer-events-none absolute top-[96px] right-[var(--edge)] max-lg:hidden">
          <span className="hand rotate-[4deg] text-[22px] text-muted">faites défiler ↓</span>
        </div>
      </div>
    </section>
  );
}
