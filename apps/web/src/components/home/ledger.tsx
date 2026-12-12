'use client';
import { useRef } from 'react';
import { CTA, Note } from '@/components/ui';
import { Draw } from '@/components/draw';
import { MOTION, ScrollTrigger, gsap, useGSAP } from '@/components/motion/gsap';
import { DEMO } from '@/demo-atelier';

/** Lignes du plus ancien au plus récent : elles s'écrivent de haut en bas au scroll. */
const ROWS = [...DEMO.registry].reverse();
const SOURCE: Record<string, string> = { Achat: 'Achats', Vente: 'Factures', Fonte: 'Fontes' };

/**
 * « Votre livre de police se remplit tout seul » : une page de registre dont les lignes s'écrivent au scroll,
 * chacune avec l'écran d'où elle vient. Exemple tiré de l'atelier fictif (src/demo-atelier.ts).
 */
export function Ledger() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION, () => {
      const rows = gsap.utils.toArray<HTMLElement>('.ledger-row', root.current);
      // Joué une fois, à l'arrivée du registre : une ligne écrite ne s'efface pas en remontant.
      const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.out' } });
      gsap.set(rows.map((r) => r.querySelector('.ink')), { clipPath: 'inset(0 100% 0 0)' });
      gsap.set(rows.map((r) => r.querySelector('.src')), { opacity: 0, x: -6 });
      gsap.set('.ledger-stamp', { opacity: 0, scale: 1.6, rotation: -18 });
      rows.forEach((r, i) => {
        tl.to(r.querySelector('.ink'), { clipPath: 'inset(0 0% 0 0)', duration: 0.55, ease: 'power1.inOut' }, i * 0.32)
          .to(r.querySelector('.src'), { opacity: 1, x: 0, duration: 0.35 }, i * 0.32 + 0.4);
      });
      tl.to('.ledger-stamp', { opacity: 1, scale: 1, rotation: -8, duration: 0.5, ease: 'back.out(2)' }, '+=0.1');
      ScrollTrigger.create({ trigger: root.current!.querySelector('.ledger'), start: 'top 72%', once: true, onEnter: () => tl.play() });
    });
  }, { scope: root });

  const COLS = 'grid grid-cols-[76px_52px_minmax(0,1fr)_104px_66px_72px] items-center gap-x-3 px-6';
  return (
    <section ref={root} id="livre-de-police" className="wrap cols gap-y-14 py-24 lg:py-36">
      <div className="col-span-full lg:col-span-5 lg:pt-6 lg:pr-14">
        <Note rotate={-3}>registres</Note>
        <h2 className="display mt-6 text-[44px] sm:text-[64px]">
          Votre livre de police <span className="relative text-garnet-600">se remplit tout seul.<Draw className="absolute -bottom-2 left-0 h-3 w-full text-gold" d="M2 6 C 50 2, 120 9, 198 3" /></span>
        </h2>
        <p className="mt-8 text-[18px] leading-relaxed text-ink/70">
          Vous achetez, vous fondez, vous vendez : la ligne s’écrit à ce moment-là, avec le métal, le titre, le poids et le vendeur.
          Elle ne se modifie plus ; une erreur se corrige par une contre-écriture. Le jour où on vous le demande, vous exportez la période en PDF ou en CSV.
        </p>
        <p className="mt-6 border-l-2 border-gold pl-4 text-[14.5px] leading-relaxed text-muted">
          Le format proposé reprend les informations habituellement demandées. Il est à faire valider par votre bureau de garantie : rien dans OrfèSync ne vaut validation officielle.
        </p>
        <div className="mt-8"><CTA href="/fonctionnalites/livre-de-police" variant="ghost">Le livre de police</CTA></div>
      </div>

      <div className="col-span-full lg:col-span-7 lg:self-center">
        <div className="ledger sheet grain relative overflow-hidden">
          <div className="flex items-baseline justify-between gap-4 border-b border-garnet-200 bg-garnet-50 px-6 py-4">
            <p className="text-[18px] font-medium tracking-tight text-garnet-800">Livre de police</p>
            <p className="font-mono text-[12px] text-muted">{DEMO.atelier} · déc. 2026</p>
          </div>
          <div className="overflow-x-auto">
            <div role="table" aria-label="Exemple de livre de police" className="min-w-[640px] text-[14px]">
              <div role="row" className={`${COLS} border-b border-garnet-200 py-3 font-mono text-[11px] tracking-wider text-muted uppercase`}>
                <span role="columnheader">N°</span><span role="columnheader">Date</span><span role="columnheader">Opération</span>
                <span role="columnheader">Depuis</span><span role="columnheader">Métal</span><span role="columnheader" className="text-right">Poids</span>
              </div>
              {ROWS.map((r) => (
                <div role="row" key={r.n} className="ledger-row relative border-b border-dashed border-garnet-200 last:border-0">
                  <div className={`ink ${COLS} min-h-[64px] py-3`}>
                    <span role="cell" className="font-mono text-[12.5px] text-muted">{r.n}</span>
                    <span role="cell" className="font-mono text-[12.5px]">{r.date}</span>
                    <span role="cell" className="min-w-0 leading-snug"><span className="font-medium">{r.kind}</span> · {r.what}{r.who !== '—' && <span className="block truncate text-[12.5px] text-muted">{r.who}{r.idDoc !== '—' ? ` · ${r.idDoc}` : ''}</span>}</span>
                    <span role="cell" className="src hand text-[17px] leading-none whitespace-nowrap text-garnet-600">↙ {SOURCE[r.kind] ?? ''}</span>
                    <span role="cell" className="font-mono text-[12.5px] whitespace-nowrap">{r.metal}</span>
                    <span role="cell" className="text-right font-mono text-[12.5px] whitespace-nowrap">{r.grams}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-garnet-200 px-6 py-4 font-mono text-[12px] text-muted">
            <span>Chaîne vérifiée · {ROWS.length} lignes</span>
            <span>Export PDF · CSV</span>
          </div>
          <span className="ledger-stamp pointer-events-none absolute bottom-3 left-[calc(50%-36px)] grid size-[72px] rotate-[-8deg] place-items-center rounded-full border-2 border-garnet-600/70 bg-white/60 text-center font-mono text-[9.5px] leading-tight text-garnet-600/80 uppercase">
            {DEMO.initials}<br />non<br />modifiable
          </span>
        </div>
      </div>
    </section>
  );
}
