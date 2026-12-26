'use client';
import { useRef, useState } from 'react';
import { Note } from '@/components/ui';
import { ScrollLink } from '@/components/scroll-link';
import { Draw } from '@/components/draw';
import { SplitHeading } from '@/components/motion/split-heading';
import { Check, Globe, Sparkles, Zap } from '@/components/icons';
import { MOTION, ScrollTrigger, gsap, useGSAP } from '@/components/motion/gsap';
import { MiniRing } from '@/components/home/site-teaser';

/* ——— L'offre ——— */
const OFFER = [
  { icon: Sparkles, note: 'à votre image', title: 'Design sur mesure', text: 'Pas un thème de plus : une mise en page pensée pour vos bijoux, vos matières et votre façon de travailler. De grandes photos, des textes qui vous ressemblent.', points: ['Maquette validée avec vous avant toute construction', 'Pensé d’abord pour le téléphone', 'Rapide, sobre, bien référencé'] },
  { icon: Zap, note: 'relié à l’app', title: 'Boutique branchée sur OrfèSync', text: 'Votre catalogue vit dans OrfèSync, le site le lit. Une pièce vendue au salon disparaît du site ; une commande en ligne entre dans votre atelier.', points: ['Modèles, déclinaisons, photos et prix repris de l’app', 'Pièces disponibles toujours exactes', 'Commandes transformées en ventes'] },
  { icon: Globe, note: 'on s’occupe du reste', title: 'Mise en ligne et suivi', text: 'Nom de domaine, hébergement, adresses e-mail, mentions légales : nous mettons tout en place, puis nous restons là quand vous avez besoin d’une retouche.', points: ['Site et domaine à votre nom', 'Paiement Stripe : carte, Apple Pay, Google Pay', 'Une vraie personne pour les questions'] },
];

export function SiteOffer() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      gsap.from('.so-card', { opacity: 0, y: 40, rotate: (i: number) => (i - 1) * 1.5, duration: 0.9, ease: 'power3.out', stagger: 0.12, scrollTrigger: { trigger: root.current, start: 'top 70%', once: true } });
    });
  }, { scope: root });
  return (
    <section ref={root} id="offre" className="wrap cols gap-y-12 py-24 lg:py-36">
      <div className="col-span-full lg:col-span-8">
        <Note rotate={-3}>ce que nous faisons</Note>
        <SplitHeading className="display mt-6 text-[42px] sm:text-[64px]">Un vrai site de créatrice, <span className="text-garnet-600">pas un modèle de plus.</span></SplitHeading>
      </div>
      <p className="col-span-full text-[18px] leading-relaxed text-ink/70 lg:col-span-4 lg:self-end">Nous connaissons votre métier parce que nous construisons l’app qui tient votre atelier. Votre site part de là.</p>
      <div className="col-span-full grid gap-6 md:grid-cols-3 md:gap-0 md:pr-px">
        {OFFER.map(({ icon: Icon, ...o }) => (
          <article key={o.title} className="so-card sheet grain flex flex-col p-7 sm:p-8 md:-mr-px">
            <div className="flex items-center justify-between">
              <span className="grid size-11 place-items-center bg-garnet-600 text-white shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.2)]"><Icon className="size-5" strokeWidth={1.5} /></span>
              <span className="hand rotate-[3deg] text-[20px] text-muted">{o.note}</span>
            </div>
            <h3 className="mt-7 text-[26px] leading-tight font-medium tracking-tight">{o.title}</h3>
            <p className="mt-3 text-[15.5px] leading-relaxed text-ink/70">{o.text}</p>
            <ul className="mt-6 border-t border-dashed border-garnet-400/60">
              {o.points.map((pt) => <li key={pt} className="flex gap-3 border-b border-dashed border-garnet-400/60 py-2.5 text-[14.5px]"><Check className="mt-0.5 size-4 shrink-0 text-garnet-600" strokeWidth={1.75} />{pt}</li>)}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ——— La synchronisation ——— */
const TO_SITE = [
  ['Modèles et déclinaisons', 'tailles, métaux, finitions'],
  ['Photos', 'prises au téléphone, déjà allégées'],
  ['Prix', 'y compris au cours du jour'],
  ['Pièces disponibles', 'calculées depuis votre stock'],
  ['Collections', 'l’ordre et les nouveautés'],
];
const TO_APP = [
  ['Commande', 'devient une vente dans OrfèSync'],
  ['Stock', 'la pièce sort, partout'],
  ['Recettes', 'le montant entre dans votre livre'],
  ['Livre de police', 'la ligne s’écrit si besoin'],
  ['Fiche cliente', 'créée ou complétée'],
];

function SyncList({ title, items, side }: { title: string; items: string[][]; side: 'l' | 'r' }) {
  return (
    <div className="sheet grain p-6 sm:p-8">
      <p className="font-mono text-[11.5px] tracking-wider text-muted uppercase">{title}</p>
      <ul className="mt-4">
        {items.map(([a, b]) => (
          <li key={a} className={`sy-row sy-${side} flex items-center gap-4 border-t border-dashed border-garnet-200 py-3.5`}>
            <span className="sy-tick grid size-6 shrink-0 place-items-center rounded-full bg-[#ecf7ef] text-[#2f7a49]"><Check className="size-3.5" strokeWidth={2.5} /></span>
            <span className="min-w-0"><span className="block text-[16px] font-medium">{a}</span><span className="block text-[13.5px] text-muted">{b}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteSync() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const q = gsap.utils.selector(root);
      gsap.set(q('.sy-tick'), { scale: 0, opacity: 0 });
      gsap.set(q('.sy-row'), { opacity: 0.35 });
      const tl = gsap.timeline({ paused: true });
      q('.sy-l').forEach((r: Element, i: number) => tl.to(r, { opacity: 1, duration: 0.3 }, i * 0.18).to(r.querySelector('.sy-tick'), { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2.4)' }, i * 0.18 + 0.1));
      q('.sy-r').forEach((r: Element, i: number) => tl.to(r, { opacity: 1, duration: 0.3 }, 1.1 + i * 0.18).to(r.querySelector('.sy-tick'), { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2.4)' }, 1.2 + i * 0.18));
      ScrollTrigger.create({ trigger: root.current, start: 'top 60%', once: true, onEnter: () => tl.play() });
    });
  }, { scope: root });

  return (
    <section ref={root} id="synchro" className="relative scroll-mt-20 bg-garnet-50 py-24 lg:py-36">
      <div className="wrap cols gap-y-12">
        <div className="col-span-full text-center lg:col-span-8 lg:col-start-3">
          <Note rotate={-3}>la synchronisation</Note>
          <SplitHeading className="display mt-6 text-[42px] sm:text-[64px]">Une seule saisie. <span className="text-garnet-600">Deux sens.</span></SplitHeading>
          <p className="mx-auto mt-6 max-w-[620px] text-[18px] leading-relaxed text-ink/70">Votre atelier OrfèSync reste la référence. Le site lit ce que vous publiez, et lui renvoie ce qu’il vend : vous ne tapez jamais deux fois la même chose.</p>
        </div>

        <div className="col-span-full grid items-stretch gap-6 lg:grid-cols-[1fr_120px_1fr]">
          <SyncList title="D’OrfèSync vers votre site" items={TO_SITE} side="l" />
          {/* le fil : deux étincelles qui circulent en sens inverse */}
          <div className="relative flex items-center justify-center max-lg:h-24" aria-hidden>
            <div className="absolute bg-garnet-600/70 max-lg:inset-y-0 max-lg:left-1/2 max-lg:w-[3px] max-lg:-translate-x-1/2 lg:inset-x-0 lg:top-1/2 lg:h-[3px] lg:-translate-y-1/2" />
            <span className="sync-spark sync-spark-a" />
            <span className="sync-spark sync-spark-b" />
            <span className="relative z-10 grid size-14 place-items-center rounded-full border border-garnet-600 bg-white font-mono text-[11px] text-garnet-800 shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.15)]">sync</span>
          </div>
          <SyncList title="De votre site vers OrfèSync" items={TO_APP} side="r" />
        </div>

        <p className="col-span-full mx-auto max-w-[720px] text-center text-[14.5px] leading-relaxed text-muted lg:col-span-8 lg:col-start-3">
          Valable pour un site que nous créons comme pour votre boutique Squarespace, Shopify, WooCommerce, Wix ou Etsy actuelle : <ScrollLink to="plateformes" className="text-garnet-800 underline underline-offset-4">voir les plateformes</ScrollLink>. Mise en place avec vous, projet par projet.
        </p>
      </div>
    </section>
  );
}

/* ——— L'éditeur « Mon site » (à livrer avec le premier site : docs/16 §7) ——— */
const START = 'Bijoux en argent, faits main à Rennes.';
const TYPED = 'Nouvelle collection : Hiver 2026.';

export function SiteEditor() {
  const root = useRef<HTMLElement>(null);
  const titleEl = useRef<HTMLHeadingElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const [selected, setSelected] = useState(false);
  const [toast, setToast] = useState(false);

  const sheet = useRef<HTMLDivElement>(null);
  const publish = useRef<HTMLButtonElement>(null);
  const flash = () => { setToast(true); setTimeout(() => setToast(false), 2600); };

  useGSAP(() => {
    const el = titleEl.current!;
    gsap.matchMedia().add(MOTION, () => {
      const c = cursor.current!;
      /** Position d'un élément dans la feuille (le curseur y est positionné en absolu). */
      const at = (t: Element, fx: number, fy: number) => {
        const r = t.getBoundingClientRect(), s = sheet.current!.getBoundingClientRect();
        return { x: r.left - s.left + r.width * fx, y: r.top - s.top + r.height * fy };
      };
      gsap.set(c, { x: () => sheet.current!.clientWidth * 0.7, y: () => sheet.current!.clientHeight * 0.8, opacity: 0 });
      const typed = { n: 0 };
      const tl = gsap.timeline({ paused: true, delay: 0.3 })
        .to(c, { opacity: 1, duration: 0.3 })
        .to(c, { x: () => at(el, 0.35, 0.5).x, y: () => at(el, 0.35, 0.5).y, duration: 1.1, ease: 'power2.inOut' })
        .to(c, { scale: 0.85, duration: 0.12, yoyo: true, repeat: 1, onComplete: () => setSelected(true) })
        .to(typed, { n: TYPED.length, duration: 1.6, ease: 'none', onStart: () => { el.textContent = ''; }, onUpdate: () => { el.textContent = TYPED.slice(0, Math.round(typed.n)); } }, '+=0.25')
        .to(c, { x: () => at(publish.current!, 0.5, 0.6).x, y: () => at(publish.current!, 0.5, 0.6).y, duration: 0.9, ease: 'power2.inOut' }, '+=0.3')
        .to(c, { scale: 0.85, duration: 0.12, yoyo: true, repeat: 1, onComplete: flash })
        .to(c, { opacity: 0, duration: 0.4 }, '+=0.4');
      ScrollTrigger.create({ trigger: root.current, start: 'top 55%', once: true, onEnter: () => tl.play() });
    });
  }, { scope: root });

  return (
    <section ref={root} id="editeur" className="wrap cols gap-y-12 py-24 lg:py-36">
      <div className="col-span-full lg:col-span-4 lg:pt-6">
        <span className="inline-flex items-center gap-2 border border-garnet-200 bg-garnet-50 px-2.5 py-1 font-mono text-[11.5px] tracking-wide text-garnet-800 uppercase"><span className="size-1.5 rounded-full bg-garnet-600" />Inclus avec votre site</span>
        <h2 className="display mt-6 text-[42px] sm:text-[60px]">Votre site, <span className="relative text-garnet-600">modifiable depuis l’app.<Draw className="absolute -bottom-2 left-0 h-3 w-full text-gold" d="M2 6 C 50 2, 120 9, 198 3" /></span></h2>
        <p className="mt-7 text-[17px] leading-relaxed text-ink/70">L’écran « Mon site » d’OrfèSync : vous voyez votre site tel qu’il est en ligne, vous cliquez sur un texte pour le réécrire, vous changez une photo depuis vos modèles, vous publiez. Sans prestataire, sans code.</p>
        <ul className="mt-7 border-t border-dashed border-garnet-400/60">
          {['Textes modifiés directement sur la page', 'Photos choisies dans la galerie de vos modèles', 'Un bouton « Publier », et c’est en ligne'].map((x) => <li key={x} className="flex gap-3 border-b border-dashed border-garnet-400/60 py-3 text-[15px]"><Check className="mt-0.5 size-4 shrink-0 text-garnet-600" strokeWidth={1.75} />{x}</li>)}
        </ul>
        <p className="hand mt-6 rotate-[-2deg] text-[21px] text-muted">→ essayez : cliquez sur le titre de l’aperçu</p>
      </div>

      <div className="col-span-full lg:col-span-8 lg:pl-12">
        <div ref={sheet} className="sheet relative overflow-hidden">
          {/* barre de l'app */}
          <div className="flex items-center justify-between border-b border-line bg-[#f5efea] px-4 py-2.5">
            <span className="flex gap-1.5" aria-hidden>{['#e7b7b0', '#ecd3a5', '#c9dcc2'].map((c) => <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />)}</span>
            <span className="font-mono text-[12px] text-muted">OrfèSync · Mon site</span>
            <button ref={publish} type="button" onClick={flash} className="bg-garnet-600 px-3 py-1 font-mono text-[12px] text-white hover:bg-garnet-800">Publier</button>
          </div>
          <div className="grid sm:grid-cols-[180px_1fr]">
            <aside className="border-r border-line bg-garnet-50/60 p-4 text-[13.5px] max-sm:hidden">
              <p className="font-mono text-[10.5px] tracking-wider text-muted uppercase">Pages</p>
              <ul className="mt-2 space-y-1">{['Accueil', 'Collections', 'Sur-mesure', 'L’atelier'].map((pg, i) => <li key={pg} className={i === 0 ? 'bg-white px-2 py-1 font-medium text-garnet-800 ring-1 ring-garnet-200' : 'px-2 py-1 text-ink/70'}>{pg}</li>)}</ul>
              <p className="mt-6 font-mono text-[10.5px] tracking-wider text-muted uppercase">Blocs</p>
              <ul className="mt-2 space-y-1">{['En-tête', 'Titre', 'Nouveautés', 'Pied de page'].map((b) => <li key={b} className={b === 'Titre' && selected ? 'bg-white px-2 py-1 font-medium text-garnet-800 ring-1 ring-garnet-200' : 'px-2 py-1 text-ink/70'}>{b}</li>)}</ul>
            </aside>
            <div className="relative bg-[#fffdfb] p-5 sm:p-8">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <span className="text-[15px] font-semibold tracking-tight">Atelier des Lices</span>
                <span className="flex gap-4 text-[12.5px] text-ink/60 max-sm:hidden"><span>Collections</span><span>Sur-mesure</span><span>L’atelier</span></span>
              </div>
              <p className="mt-7 font-mono text-[11px] text-garnet-600">Collection Hiver 2026</p>
              <div className="relative mt-2">
                {selected && (
                  <div className="absolute -top-11 left-0 z-10 flex items-center gap-px border border-garnet-200 bg-white text-[12px] shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.15)]" aria-hidden>
                    {['Texte', 'G', 'I', 'Lien'].map((t) => <span key={t} className={`px-2.5 py-1.5 ${t === 'G' ? 'font-bold' : t === 'I' ? 'italic' : ''} ${t === 'Texte' ? 'bg-garnet-600 text-white' : 'text-ink/70'}`}>{t}</span>)}
                  </div>
                )}
                <h3
                  ref={titleEl}
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck={false}
                  onFocus={() => setSelected(true)}
                  aria-label="Titre de l’aperçu, modifiable"
                  className={`text-[30px] leading-[1.05] font-medium tracking-tight outline-none sm:text-[40px] ${selected ? 'outline-2 outline-offset-4 outline-dashed outline-garnet-400' : 'hover:outline-1 hover:outline-offset-4 hover:outline-dashed hover:outline-garnet-200'}`}
                >{START}</h3>
              </div>
              <p className="mt-4 max-w-[420px] text-[14px] text-ink/60">Pièces uniques et petites séries, dessinées et fabriquées à l’atelier.</p>
              <div className="mt-6 grid grid-cols-3 gap-3">
                {['Créoles « Lices »', 'Jonc martelé', 'Bague « Lices »'].map((n, i) => (
                  <div key={n} className="border border-line bg-white p-2">
                    <div className="aspect-[4/3] overflow-hidden"><MiniRing tilt={[-20, 0, 12][i]} /></div>
                    <p className="mt-2 truncate text-[12.5px] font-medium">{n}</p>
                    <p className="font-mono text-[11.5px] text-muted">{['74,00 €', '89,00 €', '96,00 €'][i]}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <span ref={cursor} className="pointer-events-none absolute top-0 left-0 z-20 opacity-0" aria-hidden>
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2 L4 19 L8.5 15 L11.5 22 L14.5 20.7 L11.6 14 L18 14 Z" fill="#2a1418" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
          </span>
          <div role="status" aria-live="polite" className={`absolute right-4 bottom-4 left-4 border border-garnet-200 bg-white px-4 py-3 text-[13.5px] shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.15)] transition-all duration-300 sm:left-auto ${toast ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0'}`}>
            {toast && <><strong className="font-medium">Démonstration.</strong> Dans OrfèSync, ce bouton met vos changements en ligne.</>}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ——— Les étapes ——— */
const STEPS = [
  ['Échange', 'Un appel ou un rendez-vous à l’atelier : vos bijoux, vos clientes, ce que le site doit faire.'],
  ['Maquette', 'Une proposition visuelle de l’accueil et d’une fiche produit, retouchée jusqu’à ce qu’elle vous ressemble.'],
  ['Construction et connexion', 'Nous construisons le site et le relions à votre atelier OrfèSync : catalogue, stock, commandes.'],
  ['Mise en ligne', 'Domaine, paiement, mentions légales, derniers tests sur téléphone : votre site ouvre.'],
];

export function SiteSteps() {
  return (
    <section className="wrap py-24 lg:py-32">
      <div className="max-w-[760px]">
        <Note rotate={-3}>comment ça se passe</Note>
        <SplitHeading className="display mt-6 text-[42px] sm:text-[64px]">Quatre étapes, <span className="text-garnet-600">un interlocuteur.</span></SplitHeading>
      </div>
      <ol className="relative mt-14 grid gap-8 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        <Draw className="absolute top-6 left-6 hidden h-3 w-[calc(100%-48px)] text-garnet-400 lg:block" d="M2 6 C 60 2, 140 10, 198 4" />
        {STEPS.map(([t, d], i) => (
          <li key={t} className="relative">
            <span className="relative z-10 grid size-12 place-items-center rounded-full border border-garnet-600 bg-white font-mono text-[15px] text-garnet-800 shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.15)]">{i + 1}</span>
            <h3 className="mt-5 text-[22px] font-medium tracking-tight">{t}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-ink/70">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ——— Les plateformes : garder sa boutique, la relier ——— */
const PLATFORMS = ['Squarespace', 'Shopify', 'WooCommerce', 'Wix', 'Etsy'];
/** Centres verticaux des pastilles (repère 600 × 380 de l'illustration). */
const PY = [38, 114, 190, 266, 342];
const SYNCED = [
  ['Stock et pièces disponibles', 'une vente au salon retire la pièce de votre boutique'],
  ['Prix, photos, descriptions', 'mis à jour depuis vos modèles OrfèSync'],
  ['Commandes', 'reversées dans l’app : stock, recettes, livre de police, cliente'],
];

export function SitePlatforms() {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const q = gsap.utils.selector(root);
      gsap.set(q('.pf-chip'), { opacity: 0, x: -24 });
      gsap.set(q('.pf-on'), { opacity: 0, scale: 0.6 });
      gsap.set(q('.pf-wire'), { opacity: 0 });
      const tl = gsap.timeline({ paused: true })
        .to(q('.pf-chip'), { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out', stagger: 0.09 })
        .to(q('.pf-wire'), { opacity: 1, duration: 0.5, stagger: 0.09 }, 0.35)
        .to(q('.pf-on'), { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(2.4)', stagger: 0.09 }, 0.7);
      ScrollTrigger.create({ trigger: root.current, start: 'top 65%', once: true, onEnter: () => tl.play() });
    });
  }, { scope: root });

  return (
    <section ref={root} id="plateformes" className="wrap cols scroll-mt-20 gap-y-12 py-24 lg:py-36">
      <div className="col-span-full lg:col-span-5 lg:self-center">
        <Note rotate={-3}>vous avez déjà une boutique ?</Note>
        <SplitHeading className="display mt-6 text-[42px] sm:text-[60px]">Gardez votre Squarespace. <span className="text-garnet-600">On le relie.</span></SplitHeading>
        <p className="mt-7 text-[17px] leading-relaxed text-ink/70">
          Squarespace, Shopify, WooCommerce, Wix ou Etsy : pas besoin de tout refaire. Nous branchons votre boutique actuelle sur votre atelier OrfèSync, et elle se met à jour toute seule.
        </p>
        <ul className="mt-8 border-t border-dashed border-garnet-400/60">
          {SYNCED.map(([a, b]) => (
            <li key={a} className="flex gap-3 border-b border-dashed border-garnet-400/60 py-3.5">
              <Check className="mt-1 size-4 shrink-0 text-garnet-600" strokeWidth={1.75} />
              <span><span className="block text-[16px] font-medium">{a}</span><span className="block text-[14px] text-muted">{b}</span></span>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-[13.5px] leading-relaxed text-muted">Ce qu’une plateforme laisse synchroniser dépend de son offre et de votre formule : nous le vérifions avec vous avant le devis.</p>
      </div>

      <div className="col-span-full lg:col-span-7 lg:col-start-6 lg:pl-8">
        <div className="relative aspect-[600/380] w-full" aria-hidden>
          <svg viewBox="0 0 600 380" className="absolute inset-0 size-full overflow-visible">
            {PY.map((y, i) => {
              const d = `M 206 ${y} C 320 ${y}, 300 190, 398 190`;
              return (
                <g key={y} className="pf-wire">
                  <path d={d} fill="none" stroke="oklch(0.42 0.13 20 / .22)" strokeWidth="5" strokeLinecap="round" />
                  <path d={d} fill="none" className="st-wire" stroke="var(--garnet-600)" strokeWidth="1.6" strokeLinecap="round" />
                  <circle r="4.5" className="st-dot" fill="#fff4dc" stroke="oklch(0.78 0.13 80)" strokeWidth="2.5">
                    <animateMotion dur={`${2.4 + i * 0.3}s`} repeatCount="indefinite" path={d} keyPoints={i % 2 ? '1;0' : '0;1'} keyTimes="0;1" calcMode="linear" begin={`${-i * 0.7}s`} />
                  </circle>
                </g>
              );
            })}
          </svg>
          {PLATFORMS.map((p, i) => (
            <div key={p} className="pf-chip sheet absolute left-0 flex h-[13.5%] w-[34%] -translate-y-1/2 items-center justify-between px-[3%]" style={{ top: `${(PY[i]! / 380) * 100}%` }}>
              <span className="text-[13px] font-semibold tracking-tight sm:text-[16px]">{p}</span>
              <span className="pf-on flex items-center gap-1.5 font-mono text-[9.5px] text-[#2f7a49] sm:text-[11px]"><span className="size-1.5 rounded-full bg-[#2f7a49]" />relié</span>
            </div>
          ))}
          <div className="sheet-garnet grain absolute top-[22%] left-[66.5%] flex h-[56%] w-[33.5%] flex-col justify-between p-[3%] shadow-[8px_10px_0_-2px_oklch(0.2_0.08_20/0.2)]">
            <div>
              <p className="font-mono text-[9px] tracking-wider text-white/60 uppercase sm:text-[11px]">votre atelier</p>
              <p className="mt-1 text-[17px] font-semibold tracking-tight sm:text-[24px]">OrfèSync</p>
            </div>
            <ul className="space-y-1.5 text-[10px] text-white/85 sm:text-[13px]">
              {['Stock', 'Prix et photos', 'Commandes'].map((x) => <li key={x} className="flex items-center gap-1.5"><Check className="size-3 shrink-0 sm:size-3.5" strokeWidth={2.25} />{x}</li>)}
            </ul>
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          {[
            ['Vous avez déjà un site', 'Nous le relions à OrfèSync, sans changer son adresse, son design ni vos habitudes.'],
            ['Vous partez de zéro', 'Nous créons votre site sur mesure, relié dès le premier jour.'],
          ].map(([t, d]) => (
            <ScrollLink key={t} to="devis" className="group sheet grain block p-6 transition-transform hover:-translate-y-0.5">
              <p className="text-[18px] font-medium tracking-tight">{t}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink/70">{d}</p>
              <p className="hand mt-3 text-[20px] text-garnet-600 group-hover:underline">→ demander un devis</p>
            </ScrollLink>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ——— Le paiement : Stripe ——— */
const PAY = ['Carte bancaire · CB, Visa, Mastercard', 'Apple Pay', 'Google Pay', 'PayPal', 'Paiement en plusieurs fois', 'Lien de paiement par e-mail'];

export function SitePayments() {
  const root = useRef<HTMLElement>(null);
  const [paid, setPaid] = useState(false);
  useGSAP(() => {
    gsap.matchMedia().add(MOTION, () => {
      const q = gsap.utils.selector(root);
      gsap.set(q('.pay-tap'), { opacity: 0, scale: 1.6 });
      const tl = gsap.timeline({ paused: true, delay: 0.5 })
        .to(q('.pay-tap'), { opacity: 1, scale: 1, duration: 0.35, ease: 'power2.out' })
        .to(q('.pay-tap'), { scale: 0.8, duration: 0.12, yoyo: true, repeat: 1 })
        .to(q('.pay-tap'), { opacity: 0, duration: 0.25, onStart: () => setPaid(true) })
        .from(q('.pay-sale'), { opacity: 0, y: 16, duration: 0.5, ease: 'power3.out' }, '+=0.9');
      ScrollTrigger.create({ trigger: root.current, start: 'top 55%', once: true, onEnter: () => tl.play() });
    });
    // sans animation : l'état final directement
    gsap.matchMedia().add('(prefers-reduced-motion: reduce)', () => setPaid(true));
  }, { scope: root });

  return (
    <section ref={root} id="paiement" className="wrap scroll-mt-20 py-12 lg:py-20">
      <div className="sheet-garnet grain relative overflow-hidden">
        <div className="cols gap-y-12 p-7 sm:p-12 lg:p-16">
          <div className="col-span-full lg:col-span-6">
            <Note dark rotate={-3}>paiement en ligne</Note>
            <h2 className="display mt-6 text-[40px] sm:text-[58px]">Vos clientes paient comme elles veulent. <span className="text-[oklch(0.86_0.09_80)]">Jusque sur leur téléphone.</span></h2>
            <p className="mt-7 text-[17px] leading-relaxed text-white/80">
              Nous branchons <strong className="font-semibold text-white">Stripe</strong>, le prestataire de paiement utilisé par des millions de boutiques dans le monde. Carte bancaire, Apple Pay, Google Pay : en deux touches sur mobile, sans créer de compte.
            </p>
            <ul className="mt-8 flex flex-wrap gap-2">
              {PAY.map((x) => <li key={x} className="border border-white/30 bg-white/10 px-3 py-1.5 text-[13.5px] text-white/90">{x}</li>)}
            </ul>
            <ul className="mt-8 border-t border-dashed border-white/30">
              {['L’argent arrive sur votre compte bancaire, OrfèSync n’y touche jamais', 'Pas d’abonnement : des frais par paiement, ceux de Stripe', 'Chaque paiement devient une vente dans OrfèSync'].map((x) => (
                <li key={x} className="flex gap-3 border-b border-dashed border-white/30 py-3 text-[15px] text-white/90"><Check className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />{x}</li>
              ))}
            </ul>
          </div>

          <div className="col-span-full flex items-center justify-center lg:col-span-5 lg:col-start-8" aria-hidden>
            <div className="relative">
              {/* téléphone : page de paiement du site */}
              <div className="relative w-[270px] rounded-[38px] border-[7px] border-[#2a1418] bg-[#fffdfb] p-4 pt-9 text-ink shadow-[12px_16px_0_-4px_oklch(0.2_0.08_20/0.35)] sm:w-[300px]">
                <span className="absolute top-2.5 left-1/2 h-[18px] w-[84px] -translate-x-1/2 rounded-full bg-[#2a1418]" />
                <p className="text-center font-mono text-[10.5px] text-muted">atelierdeslices.fr</p>
                <div className="mt-4 flex items-center gap-3 border-b border-line pb-4">
                  <div className="size-14 shrink-0 overflow-hidden border border-line"><MiniRing tilt={12} /></div>
                  <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-medium">Bague « Lices »</p><p className="text-[12px] text-muted">Argent 925 · T54</p></div>
                  <p className="font-mono text-[13px]">96,00 €</p>
                </div>
                <div className="relative mt-4 space-y-2.5">
                  <div className="flex h-11 items-center justify-center rounded-lg bg-black text-[15px] font-medium text-white">Payer avec Apple Pay</div>
                  <div className="flex h-11 items-center justify-center rounded-lg border border-[#d7d2cf] bg-white text-[15px] font-medium">Google Pay</div>
                  <span className="pay-tap pointer-events-none absolute top-[22px] left-[62%] size-9 -translate-1/2 rounded-full border-2 border-white bg-[oklch(0.78_0.13_80/.55)] shadow-[0_0_0_6px_oklch(0.78_0.13_80/.25)]" />
                </div>
                <p className="my-3 text-center text-[11.5px] text-muted">ou par carte</p>
                <div className="rounded-lg border border-[#e2d7d2] px-3 py-2.5 font-mono text-[12.5px] text-ink/60">•••• •••• •••• 4242</div>
                <div className="mt-2.5 flex h-11 items-center justify-center rounded-lg bg-garnet-600 text-[14.5px] font-medium text-white">Payer 96,00 €</div>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted"><span className="size-1.5 rounded-full bg-[#2f7a49]" />Paiement sécurisé par Stripe</p>
                {/* paiement accepté */}
                <div className={`absolute inset-0 flex flex-col items-center justify-center rounded-[31px] bg-[#fffdfb] transition-opacity duration-500 ${paid ? 'opacity-100' : 'opacity-0'}`}>
                  <span className={`grid size-16 place-items-center rounded-full bg-[#ecf7ef] text-[#2f7a49] transition-transform duration-500 ${paid ? 'scale-100' : 'scale-50'}`}><Check className="size-8" strokeWidth={2.25} /></span>
                  <p className="mt-4 text-[17px] font-medium">Paiement accepté</p>
                  <p className="mt-1 font-mono text-[13px] text-muted">96,00 € · Apple Pay</p>
                  <p className="mt-6 px-6 text-center text-[12.5px] text-muted">Merci ! Votre bague part de l’atelier sous 48 h.</p>
                </div>
              </div>
              {/* la vente arrive dans l'app */}
              <div className="pay-sale absolute -bottom-6 -left-10 w-[230px] border border-garnet-200 bg-white p-3.5 text-ink shadow-[6px_8px_0_-2px_oklch(0.2_0.08_20/0.3)] sm:-left-20">
                <p className="font-mono text-[10px] tracking-wider text-garnet-600 uppercase">OrfèSync · vente</p>
                <p className="mt-1 text-[14px] font-medium">Commande n° 1042</p>
                <p className="text-[12px] text-muted">Bague « Lices » · stock −1 · recette +96,00 €</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

