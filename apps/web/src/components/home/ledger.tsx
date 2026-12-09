'use client';
import { useRef } from 'react';
import { CTA, Note } from '@/components/ui';
import { Draw } from '@/components/draw';
import { MOTION, gsap, useGSAP } from '@/components/motion/gsap';
import { DEMO } from '@/demo-atelier';

/** Lignes du plus ancien au plus récent : elles s'écrivent de haut en bas au scroll. */
const ROWS = [...DEMO.registry].reverse();
const SOURCE: Record<string, string> = { Achat: 'depuis Achats', Vente: 'depuis Factures', Fonte: 'depuis Fontes' };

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
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current!.querySelector('.ledger'), start: 'top 75%', end: 'bottom 55%', scrub: 0.6 } });
      rows.forEach((r, i) => {
        tl.fromTo(r.querySelector('.ink'), { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', ease: 'none', duration: 1 }, i)
          .fromTo(r.querySelector('.src'), { opacity: 0, x: -8 }, { opacity: 1, x: 0, duration: 0.4 }, i + 0.6);
      });
      tl.fromTo('.ledger-stamp', { opacity: 0, scale: 1.6, rotation: -18 }, { opacity: 1, scale: 1, rotation: -8, duration: 0.5, ease: 'back.out(2)' }, rows.length);
    });
  }, { scope: root });

  return (
    <section ref={root} id="livre-de-police" className="wrap cols gap-y-14 py-24 lg:py-36">
      <div className="col-span-full lg:col-span-5 lg:pt-6">
        <Note rotate={-3}>registres</Note>
        <h2 className="display mt-6 text-[44px] sm:text-[64px]">
          Votre livre de police <span className="relative text-garnet-600">se remplit tout seul.<Draw className="absolute -bottom-2 left-0 h-3 w-full text-gold" d="M2 6 C 50 2, 120 9, 198 3" /></span>
        </h2>
        <p className="mt-6 text-[18px] leading-relaxed text-ink/70">
          Vous achetez, vous fondez, vous vendez : la ligne s’écrit à ce moment-là, avec le métal, le titre, le poids et le vendeur.
          Elle ne se modifie plus ; une erreur se corrige par une contre-écriture. Le jour où on vous le demande, vous exportez la période en PDF ou en CSV.
        </p>
        <p className="mt-6 border-l-2 border-gold pl-4 text-[14.5px] leading-relaxed text-muted">
          Le format proposé reprend les informations habituellement demandées. Il est à faire valider par votre bureau de garantie : rien dans OrfèSync ne vaut validation officielle.
        </p>
        <div className="mt-8"><CTA href="/fonctionnalites/livre-de-police" variant="ghost">Le livre de police</CTA></div>
      </div>

      <div className="col-span-full lg:col-span-7">
        <div className="ledger sheet grain relative overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-garnet-200 bg-garnet-50 px-6 py-4">
            <p className="text-[18px] font-medium tracking-tight text-garnet-800">Livre de police</p>
            <p className="font-mono text-[12px] text-muted">{DEMO.atelier} · déc. 2026</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-[14px]">
              <thead>
                <tr className="border-b border-garnet-200 font-mono text-[11px] tracking-wider text-muted uppercase">
                  <th className="px-6 py-3 font-normal">N°</th><th className="py-3 font-normal">Date</th><th className="py-3 font-normal">Opération</th>
                  <th className="py-3 font-normal">Métal</th><th className="py-3 pr-6 text-right font-normal">Poids</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.n} className="ledger-row border-b border-dashed border-garnet-200 last:border-0">
                    <td colSpan={5} className="p-0">
                      <div className="relative">
                        <div className="ink grid grid-cols-[96px_64px_1fr_72px_88px] items-center py-3.5 pl-6">
                          <span className="font-mono text-[12.5px] text-muted">{r.n}</span>
                          <span className="font-mono text-[12.5px]">{r.date}</span>
                          <span><span className="font-medium">{r.kind}</span> · {r.what}{r.who !== '—' && <span className="block text-[12.5px] text-muted">{r.who}{r.idDoc !== '—' ? ` · ${r.idDoc}` : ''}</span>}</span>
                          <span className="font-mono text-[12.5px]">{r.metal}</span>
                          <span className="pr-6 text-right font-mono text-[12.5px]">{r.grams}</span>
                        </div>
                        <span className="src hand pointer-events-none absolute top-1/2 right-28 -translate-y-1/2 text-[16px] text-garnet-600 max-sm:hidden">↙ {SOURCE[r.kind] ?? ''}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-garnet-200 px-6 py-4 font-mono text-[12px] text-muted">
            <span>Chaîne vérifiée · {ROWS.length} lignes</span>
            <span>Export PDF · CSV</span>
          </div>
          <span className="ledger-stamp pointer-events-none absolute right-8 bottom-14 grid size-24 rotate-[-8deg] place-items-center rounded-full border-2 border-garnet-600/70 text-center font-mono text-[11px] leading-tight text-garnet-600/80 uppercase">
            {DEMO.initials}<br />non<br />modifiable
          </span>
        </div>
      </div>
    </section>
  );
}
