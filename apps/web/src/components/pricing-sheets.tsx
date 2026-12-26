'use client';
import { useRef } from 'react';
import { Check } from '@/components/icons';
import { CTA, Note } from '@/components/ui';
import { Draw } from '@/components/draw';
import { DESKTOP, gsap, useGSAP } from '@/components/motion/gsap';
import { SIGNUP_URL, cn } from '@/lib';

const ALL = ['Tous les modules : matières, fontes, fabrication, pièces, commandes, confiés, salons, factures', 'Livre de police tenu automatiquement', 'Ma compta : recettes, achats, chiffre du mois à déclarer', 'Boutique Shopify ou Squarespace synchronisée par API, ou par export', 'Pièces, modèles et clients illimités', 'Cours des métaux mis à jour chaque jour', 'Sauvegarde automatique, à l’endroit de votre choix', 'Centre d’aide et support depuis l’app'];

const PLANS = [
  { name: 'Mensuel', price: '9 €', unit: '/ mois', note: 'Sans engagement, résiliable à tout moment. TVA incluse.', features: ALL, cta: 'Commencer l’essai', tone: 'paper' as const },
  { name: 'Annuel', price: '90 €', unit: '/ an', note: '2 mois offerts — soit 7,50 € par mois. TVA incluse.', features: ALL, cta: 'Commencer l’essai', tone: 'garnet' as const, badge: 'le plus avantageux !' },
  { name: 'Essai', price: '0 €', unit: '', note: 'Pour tout essayer, avec votre vraie matière.', features: ['Toutes les fonctionnalités, sans limite', 'Sans carte bancaire', 'Un atelier d’exemple pour explorer', 'À la fin : lecture seule et export, rien n’est effacé', 'Vos données restent les vôtres, même après l’essai'], cta: 'Créer mon compte', tone: 'ink' as const },
];
const FROM = [
  { x: 380, y: 160, r: -14 },
  { x: 0, y: 220, r: 5 },
  { x: -380, y: 140, r: 16 },
];
const TO = [0, 0, 0];

/** Tarifs façon illoca : trois feuilles empilées qui se déploient au scroll. */
export function PricingSheets({ heading = true }: { heading?: boolean }) {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(DESKTOP, () => {
      const cards = gsap.utils.toArray<HTMLElement>('.plan', root.current);
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current!.querySelector('.plans'), start: 'top 95%', end: 'top 25%', scrub: 1 } });
      cards.forEach((c, i) => tl.fromTo(c, { x: FROM[i]!.x, y: FROM[i]!.y, rotation: FROM[i]!.r }, { x: 0, y: i === 1 ? -28 : 0, rotation: TO[i], ease: 'power2.out' }, 0));
    });
  }, { scope: root });

  return (
    <section ref={root} id="tarifs" className="wrap py-24 lg:py-32">
      {heading && (
        <div className="text-center">
          <Note rotate={-3}>tarifs</Note>
          <h2 className="display mt-6 text-[44px] sm:text-[72px]">Un prix. <span className="text-garnet-600">Tout inclus.</span></h2>
          <p className="mt-6 text-[19px] text-ink/70">
            <span className="relative font-medium text-ink">Essai gratuit<Draw className="absolute -bottom-1 left-0 h-2 w-full text-garnet-600" d="M2 5 Q 50 1 100 5 T 198 4" /></span>, sans carte bancaire.
          </p>
        </div>
      )}
      <div className="plans cols mt-16 gap-y-5 lg:mt-20">
        {PLANS.map((p, i) => (
          <article key={p.name} className={cn('plan grain relative col-span-full flex flex-col px-8 pt-10 pb-9 md:col-span-6 md:col-start-2 lg:col-span-4 lg:col-start-auto will-change-transform max-lg:rotate-[var(--r)]', i === 1 ? 'z-10' : 'z-0', p.tone === 'paper' && 'sheet', p.tone === 'garnet' && 'sheet-garnet', p.tone === 'ink' && 'sheet-ink')} style={{ ['--r' as string]: `${TO[i]}deg` }}>
            {p.badge && <span className="hand absolute -top-5 right-6 rotate-[4deg] bg-white px-3 py-1 text-[20px] text-garnet-600 shadow-sm">{p.badge}</span>}
            <p className="text-center text-[26px] font-medium tracking-tight">{p.name}</p>
            <p className="mt-4 text-center"><span className="display text-[64px]">{p.price}</span><span className={cn('ml-1 text-[16px]', p.tone === 'paper' ? 'text-muted' : 'text-white/65')}>{p.unit}</span></p>
            <p className={cn('mt-2 text-center text-[13.5px]', p.tone === 'paper' ? 'text-muted' : 'text-white/70')}>{p.note}</p>
            <ul className={cn('mt-8 flex-1 text-[14.5px]', p.tone === 'paper' ? '[&>li]:border-garnet-200' : '[&>li]:border-white/25')}>
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5 border-b border-dashed py-2.5">
                  <Check className={cn('mt-0.5 size-4 shrink-0', p.tone === 'paper' ? 'text-garnet-600' : 'text-white/80')} strokeWidth={1.75} />{f}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex justify-center"><CTA href={SIGNUP_URL} variant={p.tone === 'paper' ? 'primary' : 'light'}>{p.cta}</CTA></div>
          </article>
        ))}
      </div>
      <p className="mt-12 text-center font-mono text-[12px] text-muted">Paiement mensuel ou annuel · sans engagement · vos données restent les vôtres</p>
    </section>
  );
}
