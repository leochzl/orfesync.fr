'use client';
import { useRef, useState } from 'react';
import { CTA, Note } from '@/components/ui';
import { Draw } from '@/components/draw';
import { Check } from '@/components/icons';
import { MOTION, ScrollTrigger, gsap, useGSAP } from '@/components/motion/gsap';
import { DEMO } from '@/demo-atelier';

const E = DEMO.eshop;
/** Ce qui change d'une plateforme à l'autre (docs/11_ESHOP.md) : le fichier des commandes et ce qui repart vers la boutique. */
const PLATFORMS = {
  Squarespace: { file: 'commandes-squarespace.csv', back: 'Fichier produits', hint: 'à importer dans Commerce → Produits', photos: 'les photos partent avec les nouveaux produits' },
  Shopify: { file: 'orders_export.csv', back: 'Fichier produits', hint: 'à importer dans Produits → Importer', photos: 'les photos se téléchargent depuis la fiche' },
  WooCommerce: { file: 'commandes-woocommerce.csv', back: 'Fichier produits', hint: 'à importer dans Produits → Importer', photos: 'les photos se téléchargent depuis la fiche' },
  Etsy: { file: 'commandes-etsy.csv', back: 'Quantités à reporter', hint: 'annonce par annonce', photos: 'les photos se téléchargent depuis la fiche' },
} as const;
type Platform = keyof typeof PLATFORMS;
const EFFECTS = ['stock', 'recettes', 'livre de police', 'cliente'];

/** Photo de la bague « Lices » (mêmes 4 angles que la scène 3D) : vignettes du fichier produits. */
function RingPhoto({ angle }: { angle: number }) {
  const [rx, ry, rot, r] = ([[13, 13, 0, 1], [13, 7.5, -20, 1], [12, 11, 0, 1], [20, 10, 10, 1.5]] as const)[angle % 4]!;
  const top = angle % 4 === 2 ? 22 : 24 - ry;
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
      <defs>
        <linearGradient id={`rp-bg-${angle}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f7f1ea" /><stop offset="1" stopColor="#e6d8c6" /></linearGradient>
        <linearGradient id={`rp-ag-${angle}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f5f7" /><stop offset=".5" stopColor="#b9bec6" /><stop offset="1" stopColor="#9aa0a8" /></linearGradient>
      </defs>
      <rect width="48" height="48" fill={`url(#rp-bg-${angle})`} />
      {angle % 4 !== 2 && <ellipse cx="24" cy={24 + ry + 2} rx={rx} ry="2.4" fill="#5a1820" opacity=".14" />}
      <g transform={`rotate(${rot} 24 24)`}>
        <ellipse cx="24" cy="24" rx={rx} ry={ry} fill="none" stroke={`url(#rp-ag-${angle})`} strokeWidth={2.8 * r} />
        <circle cx="24" cy={top} r={3.6 * r} fill="#c9ced6" />
        <circle cx="24" cy={top} r={3 * r} fill="#8a2a35" />
        <circle cx={23 - r} cy={top - r} r={0.9 * r} fill="#fff" opacity=".8" />
      </g>
    </svg>
  );
}

/**
 * « Vendu en ligne, sorti du stock » : l'export des commandes d'une boutique en ligne entre dans OrfèSync,
 * chaque vente coche le stock, les recettes et le livre de police ; le fichier produits repart vers la boutique.
 * Échanges par fichiers (docs/11_ESHOP.md) : jamais de promesse de synchronisation directe.
 */
export function Eshop() {
  const root = useRef<HTMLElement>(null);
  const [platform, setPlatform] = useState<Platform>(E.platform as Platform);
  const P = PLATFORMS[platform];
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      const q = gsap.utils.selector(root);
      // Joué une fois : les commandes importées ne « se désimportent » pas en remontant.
      gsap.set(q('.es-file'), { opacity: 0, y: -14, rotation: -4 });
      gsap.set(q('.es-row'), { opacity: 0, x: -16 });
      gsap.set(q('.es-tick'), { opacity: 0, scale: 0.4 });
      gsap.set(q('.es-back'), { opacity: 0, y: 12 });
      const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.out' } })
        .to(q('.es-file'), { opacity: 1, y: 0, rotation: 0, duration: 0.5, ease: 'back.out(1.6)' })
        .to(q('.es-row'), { opacity: 1, x: 0, duration: 0.45, stagger: 0.22 }, '+=0.1');
      q('.es-row').forEach((r: Element, i: number) => {
        tl.to(r.querySelectorAll('.es-tick'), { opacity: 1, scale: 1, duration: 0.3, stagger: 0.1, ease: 'back.out(2.4)' }, 0.75 + i * 0.22);
      });
      tl.to(q('.es-back'), { opacity: 1, y: 0, duration: 0.5 }, '+=0.15');
      ScrollTrigger.create({ trigger: q('.es-sheet')[0], start: 'top 72%', once: true, onEnter: () => tl.play() });
    });
  }, { scope: root });

  return (
    <section ref={root} id="boutique-en-ligne" className="wrap cols gap-y-14 py-24 lg:py-36">
      <div className="col-span-full lg:order-2 lg:col-span-5 lg:pt-6 lg:pl-14">
        <Note rotate={-3}>boutique en ligne</Note>
        <h2 className="display mt-6 text-[44px] sm:text-[64px]">
          Vendu en ligne, <span className="relative text-garnet-600">sorti du stock.<Draw className="absolute -bottom-2 left-0 h-3 w-full text-gold" d="M2 6 C 50 2, 120 9, 198 3" /></span>
        </h2>
        <p className="mt-8 text-[18px] leading-relaxed text-ink/70">
          Vous vendez aussi sur Squarespace, Shopify, WooCommerce ou Etsy ? Importez l’export de vos commandes : chaque vente sort la bonne pièce de votre stock,
          compte dans vos recettes, s’inscrit au livre de police et range l’acheteuse dans vos clientes. Dans l’autre sens, OrfèSync prépare le fichier produits
          à renvoyer à votre boutique : prix, pièces disponibles et, pour Squarespace, les photos prises au téléphone.
        </p>
        <ul className="mt-7 border-t border-dashed border-garnet-400/60">
          {['Catalogue repris depuis votre boutique, déclinaisons et photos comprises', 'Commandes importées : stock, recettes, livre de police et fiche cliente', 'Une commande déjà importée n’est jamais comptée deux fois', 'Par fichiers : rien à installer, aucun accès à votre boutique'].map((p) => (
            <li key={p} className="flex gap-3 border-b border-dashed border-garnet-400/60 py-3 text-[15px]"><Check className="mt-0.5 size-4 shrink-0 text-garnet-600" strokeWidth={1.75} />{p}</li>
          ))}
        </ul>
        <div className="mt-8"><CTA href="/fonctionnalites/boutique-en-ligne" variant="ghost">La boutique en ligne</CTA></div>
      </div>

      <div className="col-span-full lg:order-1 lg:col-span-7 lg:self-center">
        <div className="es-sheet sheet grain relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-garnet-200 bg-garnet-50 px-6 py-4">
            <p className="text-[18px] font-medium tracking-tight text-garnet-800">Boutique en ligne</p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Votre plateforme">
              {(Object.keys(PLATFORMS) as Platform[]).map((p) => (
                <button key={p} type="button" aria-pressed={p === platform} onClick={() => setPlatform(p)}
                  className={`px-2 py-0.5 font-mono text-[11.5px] transition-colors ${p === platform ? 'bg-garnet-600 text-white' : 'border border-garnet-200 bg-white text-muted hover:border-garnet-600 hover:text-garnet-800'}`}>{p}</button>
              ))}
            </div>
          </div>

          <div className="px-6 pt-6 pb-2">
            <div className="flex items-center justify-between gap-4">
              <p className="font-mono text-[11px] tracking-wider text-muted uppercase">1 · Ventes en ligne → OrfèSync</p>
              <span className="es-file inline-flex items-center gap-2 border border-garnet-200 bg-white px-2.5 py-1 font-mono text-[12px] text-ink shadow-[2px_2px_0_-1px_oklch(0.36_0.12_20/0.15)]">
                <span className="grid size-5 place-items-center bg-[#2f7a49] text-[9px] font-semibold text-white">CSV</span><span key={P.file} className="animate-[fade-in_.4s_ease-out]">{P.file}</span>
              </span>
            </div>
            <ul className="mt-4">
              {E.sales.map((s) => (
                <li key={s.n} className="es-row grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-4 border-t border-dashed border-garnet-200 py-3.5 sm:grid-cols-[56px_minmax(0,1fr)_76px_auto]">
                  <span className="font-mono text-[12.5px] text-muted">{s.n}</span>
                  <span className="min-w-0 leading-snug"><span className="block truncate text-[14.5px] font-medium">{s.what}</span><span className="block text-[12.5px] text-muted">{s.who} · ticket en ligne</span></span>
                  <span className="text-right font-mono text-[12.5px] max-sm:hidden">{s.price}</span>
                  <span className="flex max-w-[15rem] flex-wrap justify-end gap-1">
                    {EFFECTS.map((e) => (
                      <span key={e} className="es-tick inline-flex items-center gap-1 bg-[#ecf7ef] px-1.5 py-0.5 text-[11px] whitespace-nowrap text-[#2f7a49]"><Check className="size-3" strokeWidth={2.5} />{e}</span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="es-back mx-6 mt-3 mb-6 flex flex-wrap items-center justify-between gap-3 border border-garnet-200 bg-white px-4 py-3">
            <div>
              <p className="font-mono text-[11px] tracking-wider text-muted uppercase">2 · OrfèSync → {platform}</p>
              <p className="mt-1 text-[14.5px]"><span className="font-medium">{E.toSend} modèles à mettre à jour</span> <span className="text-muted">· prix et pièces disponibles, {P.hint}</span></p>
              <div className="mt-2.5 flex items-center gap-2.5">
                <span className="flex gap-1">
                  {[0, 1, 2, 3].map((a) => (
                    <span key={a} className={`size-9 overflow-hidden rounded-[4px] ring-1 ring-garnet-200 ${a === 0 ? 'ring-2 ring-garnet-600' : ''}`}><RingPhoto angle={a} /></span>
                  ))}
                </span>
                <span key={platform} className="animate-[fade-in_.4s_ease-out] text-[12.5px] leading-snug text-muted">Bague « Lices » · 4 photos<br />{P.photos}</span>
              </div>
            </div>
            <span className="inline-flex h-9 items-center bg-garnet-600 px-3.5 font-mono text-[12px] whitespace-nowrap text-white">{P.back} ↓</span>
          </div>

          <div className="flex items-center justify-between border-t border-garnet-200 px-6 py-4 font-mono text-[12px] text-muted">
            <span>Décembre : {E.month.count} ventes en ligne · {E.month.total}</span>
            <span className="max-sm:hidden">Module facultatif</span>
          </div>
        </div>
      </div>
    </section>
  );
}
