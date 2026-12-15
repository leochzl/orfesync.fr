'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { CTA, Note } from '@/components/ui';
import { Draw } from '@/components/draw';
import { ScrollTrigger } from '@/components/motion/gsap';
import { grid } from '@/lib';
import type { DeskScene } from '@/components/three/desk-scene';

const FEATURES = [
  { note: 'Les vieux bijoux, pesés !', title: 'Achats', text: 'Une chaîne cassée au comptoir : vendeur, pièce d’identité, pesée par métal. 18,42 g entrent au stock, la ligne du livre de police s’écrit.', href: '/fonctionnalites/achat-vieux-bijoux' },
  { note: 'Le creuset, compté !', title: 'Fonte', text: 'Ce qui entre, ce qui sort : 42,10 g de chutes, un lingot de 41,32 g. La perte au feu se calcule toute seule.', href: '/fonctionnalites/fonte' },
  { note: 'La plaque, en stock !', title: 'Matière', text: 'Le lingot passe au laminoir et ressort en plaque. Chaque gramme reste suivi, par métal et par titre, valorisé au cours du jour : le stock se calcule, il ne se tape jamais.', href: '/fonctionnalites/fonte' },
  { note: 'Le vrai prix, enfin !', title: 'Fabrication', text: 'Six joncs, T50 à T58, une pesée, 4 h 30. Coût de revient 34,29 €, prix boutique 62 €, prix public 89 €, au cours du jour.', href: '/fonctionnalites/fabrication-prix' },
  { note: 'Les photos, rangées !', title: 'Photos', text: 'Le téléphone au-dessus de la bague, deux prises : trois-quarts, puis gros plan. Les photos s’allègent sur place, se rangent sur la fiche du modèle et partent avec vos produits vers la boutique en ligne.', href: '/fonctionnalites/boutique-en-ligne' },
  { note: 'L’inventaire, scanné !', title: 'Étiquettes', text: 'Une étiquette QR par pièce, l’appareil photo du téléphone pour scanner. Retour de salon : 11 sur 14, les écarts listés.', href: '/fonctionnalites/etiquettes-inventaire' },
  { note: 'Les boutiques, suivies !', title: 'Confiés', text: 'Bon de dépôt, commission, échéance. La boutique déclare ses ventes sur un lien privé ; vous validez le relevé.', href: '/fonctionnalites/confies-portail' },
  { note: 'Le registre, rempli !', title: 'Livre de police', text: 'Achats, ventes, fontes : chaque ligne s’écrit au moment où vous travaillez. Non modifiable, exportable en PDF.', href: '/fonctionnalites/livre-de-police' },
];
// Doit correspondre aux « knots » de desk-scene.ts (stations 1, 2, 3, 4, 11 coin photo, 5, 6, 7).
const KNOTS = [0.16, 0.25, 0.34, 0.43, 0.53, 0.63, 0.72, 0.81];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
// courbe en sinus : départ et arrivée très doux
const sm = (v: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Hero + parcours 3D : le cadre s'ouvre, la caméra traverse l'atelier, les fonctionnalités défilent. */
export function Journey() {
  const root = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let scene: DeskScene | null = null;
    let disposed = false;
    let W = window.innerWidth, H = window.innerHeight, heroTop = H * 0.4, desk = W >= 1024;
    let G = grid();
    let p = 0;

    const measure = () => {
      if (!title.current || !frame.current) return;
      // taille réelle du cadre (100svh) : sur iOS, innerHeight bouge avec la barre d'adresse
      const nw = frame.current.clientWidth || window.innerWidth, nh = frame.current.clientHeight || window.innerHeight;
      const sized = nw !== W || nh !== H;
      W = nw; H = nh; G = grid(); desk = G.cols === 12;
      const tb = title.current.getBoundingClientRect();
      heroTop = Math.min(H * 0.62, tb.height + 104 + 24);
      if (sized || !scene) scene?.resize(W, H);
      apply();
    };

    const apply = () => {
      if (!frame.current || !title.current || !caption.current) return;
      const e1 = sm(p / 0.1);
      const side = sm((p - 0.06) / 0.08) - sm((p - 0.85) / 0.08);
      // bords du cadre = bords de la grille ; en mode fonctionnalités, le cadre démarre à la 6e colonne
      const pad = G.edge;
      const col = G.edge + G.colw * 5;
      const c = {
        t: lerp(heroTop, 72, e1),
        r: pad - 1, // le liseré droit tombe sur la dernière ligne
        b: desk ? 24 : lerp(24, H * 0.42, side),
        l: desk ? lerp(pad, col, side) : pad,
      };
      frame.current!.style.clipPath = `inset(${c.t}px ${c.r}px ${c.b}px ${c.l}px)`;
      scene?.setClip(c);
      title.current!.style.transform = `translate3d(0, ${-e1 * H * 0.22}px, 0)`;
      title.current!.style.opacity = String(1 - e1 * 1.15);
      caption.current!.style.opacity = String(1 - e1 * 2);
      panels.current.forEach((el, i) => {
        if (!el) return;
        const k = KNOTS[i]!;
        // séquentiel (knots espacés de 0.09 au moins) : entrée [k−0.05 → k−0.02], sortie [k+0.02 → k+0.035]
        const inn = sm((p - (k - 0.05)) / 0.03);
        const out = sm((p - (k + 0.02)) / 0.015);
        const o = inn * (1 - out);
        el.style.opacity = String(o);
        el.style.transform = `translate3d(0, ${(1 - inn) * 24 - out * 24}px, 0)`;
        el.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
        el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      });
    };

    const st = ScrollTrigger.create({
      trigger: root.current,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (s) => { p = s.progress; scene?.setProgress(p); apply(); },
    });

    const onPointer = (e: PointerEvent) => e.pointerType === 'mouse' && scene?.setPointer((e.clientX / W) * 2 - 1, (e.clientY / H) * 2 - 1);
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('resize', measure);

    // Le cadre reste masqué tant que sa taille n'est pas définitive (polices chargées = hauteur du titre connue),
    // puis apparaît en fondu : plus de saut de taille au chargement.
    const ro = new ResizeObserver(() => measure());
    if (title.current) ro.observe(title.current);

    let io: IntersectionObserver | null = null;
    (async () => {
      await document.fonts?.ready;
      if (disposed) return;
      measure();
      frame.current?.classList.add('is-measured');
      const { createDeskScene } = await import('@/components/three/desk-scene');
      if (disposed) return;
      try {
        scene = createDeskScene(canvas.current!);
      } catch {
        return; // pas de WebGL : on garde le fond papier
      }
      // Safari iPad peut perdre le contexte WebGL (mémoire) : on le recrée au retour
      canvas.current!.addEventListener('webglcontextlost', (e) => e.preventDefault());
      scene.resize(W, H);
      measure();
      scene.jump(p);
      io = new IntersectionObserver(([e]) => (e?.isIntersecting ? scene?.start() : scene?.stop()));
      io.observe(root.current!);
      frame.current!.classList.add('is-ready');
    })();

    measure();
    return () => {
      disposed = true;
      st.kill();
      io?.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', measure);
      scene?.dispose();
    };
  }, []);

  return (
    <section ref={root} className="relative h-[1100svh]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {/* Cadre 3D */}
        <div ref={frame} className="group/frame absolute inset-0 bg-garnet-50 opacity-0 transition-opacity duration-500 [&.is-measured]:opacity-100" style={{ clipPath: 'inset(40% calc(var(--edge) - 1px) 24px var(--edge))' }}>
          <canvas ref={canvas} className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-1000 group-[.is-ready]/frame:opacity-100" />
          <div className="grain pointer-events-none absolute inset-0" />
          <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_oklch(0.36_0.12_20/0.25)]" />
          <div ref={caption} className="absolute right-[calc(var(--edge)+20px)] bottom-[44px] flex items-center gap-3">
            <p className="max-w-[260px] bg-white/85 px-2.5 py-1 text-right text-[14px] leading-snug font-medium text-garnet-900 sm:max-w-none">Le logiciel d’atelier qui pèse, calcule et tient vos registres.</p>
            <span className="grid size-7 shrink-0 place-items-center bg-garnet-600 text-[13px] text-white">✓</span>
          </div>
        </div>

        {/* Titre du hero */}
        <div ref={title} className="absolute inset-x-0 top-0 pt-[104px] will-change-transform">
          <div className="wrap relative text-center">
            <Note className="absolute -top-2 left-0 max-lg:hidden" rotate={-6}>pour les créatrices de bijoux</Note>
            <h1 className="display text-[52px] sm:text-[88px] lg:text-[112px]">
              Tout votre atelier.<br /><span className="text-garnet-600">Au gramme près.</span>
            </h1>
            <span className="hand absolute right-0 bottom-3 rotate-[3deg] text-[22px] text-muted max-lg:hidden">
              → matière, pièces, confiés,<br />
              <span className="pl-6"><span className="relative">livre de police<Draw className="absolute -bottom-1 left-0 h-3 w-full text-garnet-600" d="M2 8 L198 2" width={2} /></span></span>
            </span>
          </div>
        </div>

        {/* Panneaux des fonctionnalités */}
        <div className="pointer-events-none absolute inset-x-[var(--edge)] bottom-0 top-[58%] lg:top-[72px] lg:right-auto lg:w-[calc(var(--colw)*4)]">
          {FEATURES.map((f, i) => (
            <div key={f.title} ref={(el) => { panels.current[i] = el; }} className="invisible absolute inset-0 flex flex-col justify-center opacity-0">
              <Note num={i + 1} rotate={-2}>{f.note}</Note>
              <h2 className="display mt-4 text-[44px] sm:text-[64px] lg:mt-6 lg:text-[clamp(48px,4.6vw,76px)]">{f.title}</h2>
              <p className="mt-4 text-[16px] leading-relaxed text-ink/70 lg:mt-5 lg:text-[17px]">{f.text}</p>
              <div className="mt-6 flex items-center gap-5 max-lg:hidden">
                <CTA href={f.href} variant="ghost">En savoir plus</CTA>
                <Link href="/fonctionnalites" className="hand text-[18px] text-muted hover:text-garnet-600">↳ toutes les fonctionnalités</Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
