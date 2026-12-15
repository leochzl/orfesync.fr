import { CTA, Note } from '@/components/ui';
import { ScrollLink } from '@/components/scroll-link';
import { SITE_FROM } from '@/site-offers';
import { Check } from '@/components/icons';

/** Petite bague (argent, grenat) en SVG pour les vignettes de l'illustration. */
export function MiniRing({ tilt = 0 }: { tilt?: number }) {
  return (
    <svg viewBox="0 0 48 36" className="size-full" aria-hidden>
      <rect width="48" height="36" fill="#f3ebe1" />
      <ellipse cx="24" cy="29" rx="11" ry="2" fill="#5a1820" opacity=".12" />
      <g transform={`rotate(${tilt} 24 18)`}>
        <ellipse cx="24" cy="19" rx="10" ry={tilt ? 6 : 9} fill="none" stroke="#b9bec6" strokeWidth="2.6" />
        <circle cx="24" cy={tilt ? 12.5 : 9.5} r="3" fill="#c9ced6" />
        <circle cx="24" cy={tilt ? 12.5 : 9.5} r="2.4" fill="#8a2a35" />
      </g>
    </svg>
  );
}

const TILES = [
  { name: 'Créoles « Lices »', price: '74 €', tilt: -20 },
  { name: 'Jonc martelé', price: '89 €', tilt: 0 },
  { name: 'Bague « Lices »', price: '96 €', tilt: 12 },
];
const WIRE = 'M 236 346 C 320 410, 410 380, 420 296';

/**
 * Accueil, après « Vendu en ligne, sorti du stock » : le service de création de site relié à OrfèSync
 * (docs/16_SITE_CONNECTE.md §3). Illustration HTML + SVG : pas de WebGL de plus sur l'accueil.
 */
export function SiteTeaser() {
  return (
    <section id="site-internet" className="wrap py-12 lg:py-20">
      <div className="sheet-garnet grain relative overflow-hidden">
        <div className="cols gap-y-12 p-7 sm:p-12 lg:p-16">
          <div className="col-span-full lg:col-span-5">
            <Note dark rotate={-3}>{`nouveau · dès ${SITE_FROM} € par mois, app comprise`}</Note>
            <h2 className="display mt-6 text-[42px] sm:text-[60px]">Un site à votre image, <span className="text-[oklch(0.86_0.09_80)]">relié à votre atelier.</span></h2>
            <p className="mt-7 text-[17px] leading-relaxed text-white/80">
              Nous créons votre site vitrine ou votre boutique en ligne, branché sur OrfèSync : vos modèles, vos photos, vos prix et vos pièces disponibles s’y affichent tout seuls,
              et chaque commande revient dans votre stock, vos recettes et votre livre de police.
            </p>
            <ul className="mt-7 border-t border-dashed border-white/30">
              {['Design sur mesure, pensé pour vos bijoux', 'Catalogue et stock synchronisés avec l’app', 'Vos textes et photos modifiables depuis OrfèSync'].map((x) => (
                <li key={x} className="flex gap-3 border-b border-dashed border-white/30 py-3 text-[15px] text-white/90"><Check className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />{x}</li>
              ))}
            </ul>
            <div className="mt-9 flex flex-wrap gap-3">
              <CTA href="/site-internet" variant="light">En savoir plus</CTA>
              <ScrollLink href="/site-internet" to="devis" className="hand inline-flex h-11 items-center px-2 text-[21px] text-white/80 underline-offset-4 hover:text-white hover:underline">→ demander un devis</ScrollLink>
            </div>
          </div>

          <div className="col-span-full lg:col-span-7 lg:col-start-6 lg:self-center lg:pl-6">
            <div className="relative aspect-[600/420] w-full" aria-hidden>
              {/* le site */}
              <div className="absolute top-0 left-[26%] h-[70%] w-[71%] overflow-hidden border border-white/40 bg-[#fffdfb] text-ink shadow-[8px_10px_0_-2px_oklch(0.2_0.08_20/0.25)]">
                <div className="flex items-center gap-2 border-b border-[#e2d7d2] bg-[#f1ebe4] px-3 py-[2.2%]">
                  <span className="flex gap-1">{['#e7b7b0', '#ecd3a5', '#c9dcc2'].map((c) => <span key={c} className="size-[7px] rounded-full" style={{ background: c }} />)}</span>
                  <span className="mx-auto rounded-full bg-white px-3 py-0.5 font-mono text-[10px] text-muted sm:text-[11px]">atelierdeslices.fr</span>
                </div>
                <div className="px-[4%] pt-[3.5%]">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[12px] font-semibold tracking-tight sm:text-[15px]">Atelier des Lices</span>
                    <span className="text-[9px] text-muted sm:text-[11px]">Nouveautés</span>
                  </div>
                  <div className="mt-[4%] grid grid-cols-3 gap-[3%]">
                    {TILES.map((t, i) => (
                      <div key={t.name} className={`border bg-white p-[5%] ${i === 2 ? 'border-garnet-600' : 'border-[#eee5e1]'}`}>
                        <div className="aspect-[4/3] overflow-hidden"><MiniRing tilt={t.tilt} /></div>
                        <p className="mt-[6%] truncate text-[8.5px] font-medium sm:text-[11.5px]">{t.name}</p>
                        <p className="font-mono text-[8px] text-muted sm:text-[10.5px]">{t.price}</p>
                        {i === 2
                          ? <span className="st-stock mt-[5%] inline-grid text-[7.5px] font-semibold sm:text-[10px]"><span className="rounded-full bg-[#ecf7ef] px-1.5 py-px text-[#2f7a49]">2 en stock</span><span className="rounded-full bg-[#fbf0dc] px-1.5 py-px text-[#7a4a0a]">1 en stock</span></span>
                          : <span className="mt-[5%] inline-block rounded-full bg-[#ecf7ef] px-1.5 py-px text-[7.5px] font-semibold text-[#2f7a49] sm:text-[10px]">En stock</span>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {/* l'app */}
              <div className="absolute top-[55%] left-0 w-[40%] border border-white/40 bg-white text-ink shadow-[8px_10px_0_-2px_oklch(0.2_0.08_20/0.25)]">
                <div className="flex items-center justify-between border-b border-[#e2d7d2] bg-[#f5efea] px-2.5 py-1.5">
                  <span className="font-mono text-[8.5px] text-garnet-800 sm:text-[10.5px]">OrfèSync · Modèles</span>
                  <span className="size-1.5 rounded-full bg-[#2f7a49]" />
                </div>
                <ul className="px-2.5 py-1">
                  {TILES.map((t) => (
                    <li key={t.name} className="flex items-center justify-between gap-2 border-b border-dashed border-[#eee5e1] py-[5%] last:border-0">
                      <span className="truncate text-[8.5px] font-medium sm:text-[11px]">{t.name}</span>
                      <span className="shrink-0 rounded-full bg-[#ecf7ef] px-1.5 text-[7.5px] font-semibold text-[#2f7a49] sm:text-[9.5px]">En ligne</span>
                    </li>
                  ))}
                </ul>
              </div>
              {/* le fil et ses étincelles */}
              <svg viewBox="0 0 600 420" className="pointer-events-none absolute inset-0 size-full overflow-visible">
                <path d={WIRE} fill="none" stroke="oklch(0.86 0.09 80)" strokeWidth="2.5" strokeLinecap="round" className="st-wire" />
                <circle r="6" fill="#fff4dc" className="st-dot" style={{ filter: 'drop-shadow(0 0 6px oklch(0.78 0.13 80))' }}>
                  <animateMotion dur="3.2s" repeatCount="indefinite" path={WIRE} keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines=".6 0 .4 1" />
                </circle>
                <circle r="5" fill="#fff" className="st-dot" style={{ filter: 'drop-shadow(0 0 5px #fff)' }}>
                  <animateMotion dur="3.2s" begin="-1.6s" repeatCount="indefinite" path={WIRE} keyPoints="1;0" keyTimes="0;1" calcMode="spline" keySplines=".6 0 .4 1" />
                </circle>
              </svg>
              <span className="hand absolute right-0 -bottom-2 rotate-[-3deg] text-[20px] text-white/75 max-sm:hidden">une vente, un stock à jour ↑</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
