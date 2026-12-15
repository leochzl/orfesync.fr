import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check } from '@/components/icons';
import { CTA, H2, Note, PageHero, Section } from '@/components/ui';
import { Breadcrumbs } from '@/components/resources';
import { FaqFolder } from '@/components/faq';
import { JsonLd, abs, pageMeta, webPageLd } from '@/seo';
import { SIGNUP_URL } from '@/lib';

/**
 * Page « Catalogue de dépôt » (docs/15_CATALOGUE_DEPOT.md §8.5). Pas encore de capture réelle :
 * maquette HTML/CSS avec les photos CC0 de démonstration (public/demo, crédits dans public/demo/CREDITS.md),
 * atelier fictif « Atelier des Lices », boutique fictive « Maison Garance ».
 */
const PATH = '/catalogue-de-depot';
const TITLE = 'Catalogue de dépôt-vente pour créateurs de bijoux';
const DESCRIPTION = 'Envoyez à vos boutiques dépositaires un catalogue à vos couleurs : photos, déclinaisons, prix publics, et une page privée où la boutique indique ses ventes d’un geste.';

/** Couleur d'accent de l'atelier fictif : elle remplace le grenat d'OrfèSync dans la maquette. */
const ACCENT = '#2f5d62';
const ATELIER = 'Atelier des Lices';
const SHOP = 'Maison Garance';

type Model = { name: string; collection: string; price: string; pills: string[]; photos: [string, string?] };
const MODELS: Model[] = [
  { name: 'Lien d’or', collection: 'Bague · Or 750', price: '420 €', pills: ['T52', 'T54', 'T56'], photos: ['lien-d-or-1', 'lien-d-or-2'] },
  { name: 'Lagon', collection: 'Collier · Vermeil', price: 'dès 120 €', pills: ['Turquoise', 'Amazonite'], photos: ['lagon-1', 'lagon-2'] },
  { name: 'Envol', collection: 'Pendentif · Vermeil', price: '96 €', pills: ['42 cm', '45 cm'], photos: ['envol-1', 'envol-2'] },
  { name: 'Écume', collection: 'Boucles · Or 750', price: '260 €', pills: ['Poli'], photos: ['ecume-1'] },
  { name: 'Maillon', collection: 'Collier · Vermeil', price: 'dès 89 €', pills: ['40 cm', '45 cm'], photos: ['maillon-1', 'maillon-2'] },
  { name: 'Étoile', collection: 'Bracelet · Vermeil', price: '58 €', pills: ['16 cm', '18 cm'], photos: ['etoile-1', 'etoile-2'] },
  { name: 'Lune', collection: 'Bracelet · Vermeil', price: '54 €', pills: ['16 cm', '18 cm'], photos: ['lune-1', 'lune-2'] },
  { name: 'Triple lien', collection: 'Joncs · Laiton doré', price: '68 €', pills: ['Poli', 'Brossé'], photos: ['triple-lien-1'] },
];
const img = (n: string) => `/demo/${n}.webp`;

const FAQ: [string, string][] = [
  ['La boutique doit-elle créer un compte ?', 'Non. Elle reçoit deux liens par e-mail : le catalogue, qu’elle peut montrer à ses vendeuses ou afficher sur une tablette, et la page de gestion du dépôt, personnelle. Rien à installer, rien à payer pour la boutique.'],
  ['Mes prix d’achat ou mes marges peuvent-ils apparaître ?', 'Non. Le catalogue n’affiche que le prix public, les photos et les déclinaisons. Coût de revient, prix pro, commission et autres boutiques ne sont jamais publiés.'],
  ['Le catalogue est-il visible sur Google ?', 'Non. Les deux pages sont accessibles uniquement par leur lien, impossible à deviner, et ne sont pas indexées. Elles sont retirées à la clôture du dépôt, à l’échéance passée d’un délai, ou d’un clic.'],
  ['Comment suis-je prévenue d’une vente ?', 'Quand la boutique touche « Vendue » sur la page de gestion, vous recevez un e-mail, et la vente arrive dans OrfèSync à la synchronisation. La boutique peut annuler une erreur pendant 24 heures ; ensuite, c’est vous qui corrigez.'],
  ['Et si mes pièces n’ont pas encore de photo ?', 'Le catalogue s’affiche alors en liste soignée (référence, déclinaison, prix) au lieu des cartes. Vous pouvez ajouter des photos à tout moment : la page se met à jour.'],
];

/** Faux QR décoratif (motif déterministe + trois repères), pour les maquettes. */
function MockQr({ size = 96, seed = 7 }: { size?: number; seed?: number }) {
  const n = 21;
  const cells: [number, number][] = [];
  let x = seed;
  const finder = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    if (!finder(r, c) && x % 100 < 48) cells.push([r, c]);
  }
  const eye = (r: number, c: number) => <g key={`${r}-${c}`}><rect x={c} y={r} width={7} height={7} fill="currentColor" /><rect x={c + 1} y={r + 1} width={5} height={5} fill="#fff" /><rect x={c + 2} y={r + 2} width={3} height={3} fill="currentColor" /></g>;
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} width={size} height={size} aria-hidden className="bg-white text-ink" shapeRendering="crispEdges">
      {cells.map(([r, c]) => <rect key={`${r}.${c}`} x={c} y={r} width={1} height={1} fill="currentColor" />)}
      {eye(0, 0)}{eye(0, n - 7)}{eye(n - 7, 0)}
    </svg>
  );
}

function Monogram({ size = 40 }: { size?: number }) {
  return <span className="grid shrink-0 place-items-center font-medium text-white" style={{ width: size, height: size, background: ACCENT, fontSize: size * 0.38 }}>AL</span>;
}

/** Maquette du catalogue public, dans un cadre de navigateur. */
function CatalogueMock() {
  return (
    <div className="border border-line bg-white shadow-[0_40px_80px_-50px_oklch(0.36_0.12_20/0.45)]" role="img" aria-label={`Maquette : catalogue public de l’${ATELIER} chez ${SHOP}, huit modèles avec photo, déclinaisons et prix public`}>
      <div className="flex items-center gap-2 border-b border-line bg-[#f6f2ee] px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-ink/15" /><span className="size-2.5 rounded-full bg-ink/15" /><span className="size-2.5 rounded-full bg-ink/15" />
        <span className="ml-3 truncate bg-white px-3 py-1 font-mono text-[11.5px] text-muted">app.orfesync.fr/c/••••••••</span>
      </div>
      <div className="px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Monogram />
            <div>
              <p className="text-[18px] font-medium tracking-tight">{ATELIER}</p>
              <p className="text-[13px] text-ink/60">Pièces disponibles chez <strong className="font-medium text-ink">{SHOP}</strong> · 23 pièces · de 54 € à 420 €</p>
            </div>
          </div>
          <div className="flex gap-1.5 font-mono text-[11.5px]">
            <span className="border px-2.5 py-1 text-white" style={{ background: ACCENT, borderColor: ACCENT }}>Catalogue</span>
            <span className="border border-line px-2.5 py-1 text-ink/60">Liste</span>
            <span className="border border-line px-2.5 py-1 text-ink/60">Imprimer / PDF</span>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-1.5 text-[12px]">
          {['Tout', 'Bagues', 'Colliers', 'Bracelets', 'Boucles', 'Or 750', 'Vermeil'].map((c, i) => (
            <span key={c} className="border px-2.5 py-1" style={i === 0 ? { borderColor: ACCENT, color: ACCENT } : undefined}>{c}</span>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
          {MODELS.map((m) => (
            <div key={m.name} className="group">
              <div className="relative aspect-square overflow-hidden bg-[#f3efe9]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img(m.photos[0])} alt="" width={500} height={500} loading="lazy" className="absolute inset-0 size-full object-cover transition-opacity duration-500 group-hover:opacity-0" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.photos[1] && <img src={img(m.photos[1])} alt="" width={500} height={500} loading="lazy" className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />}
              </div>
              <p className="mt-3 text-[15px] font-medium tracking-tight">{m.name}</p>
              <p className="text-[12.5px] text-ink/55">{m.collection}</p>
              <p className="mt-1 text-[14px]">{m.price}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {m.pills.map((p) => <span key={p} className="border px-1.5 py-0.5 text-[11px]" style={{ borderColor: `${ACCENT}55`, color: ACCENT }}>{p}</span>)}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-8 flex items-center gap-2 border-t border-line pt-4 font-mono text-[11px] text-muted">Catalogue propulsé par <span className="text-garnet-600">OrfèSync</span></p>
      </div>
    </div>
  );
}

/** Maquette de la page de gestion : trois lignes, une vente qui vient d'être indiquée. */
function GestionMock() {
  const rows = [
    { ref: 'AL-26-0141', what: 'Lagon · Turquoise', price: '120 €', sold: false },
    { ref: 'AL-26-0152', what: 'Envol · 45 cm', price: '96 €', sold: true },
    { ref: 'AL-26-0160', what: 'Étoile · 16 cm', price: '58 €', sold: false },
  ];
  return (
    <div className="border border-line bg-white" role="img" aria-label="Maquette : page de gestion du dépôt, une pièce indiquée vendue">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-3"><Monogram size={32} /><div><p className="text-[14.5px] font-medium">Dépôt n° 7 · {SHOP}</p><p className="text-[12px] text-ink/55">Échéance dans 23 jours · 19 en boutique · 4 vendues</p></div></div>
        <span className="font-mono text-[11px] text-muted">Fiche d’accès · CSV</span>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.ref} className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 text-[13.5px] last:border-b-0">
            <span><span className="block font-medium">{r.what}</span><span className="font-mono text-[11px] text-muted">{r.ref} · {r.price}</span></span>
            {r.sold
              ? <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px]" style={{ color: ACCENT }}><Check className="size-3.5" strokeWidth={2} />Vendue aujourd’hui · annuler</span>
              : <span className="border px-3 py-1.5 text-[12.5px] text-white" style={{ background: ACCENT, borderColor: ACCENT }}>Vendue</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Maquette de l'e-mail envoyé à la boutique : mosaïque, deux boutons, QR de la page de gestion. */
function MailMock() {
  return (
    <div className="border border-line bg-white" role="img" aria-label="Maquette : e-mail envoyé à la boutique avec photos, bouton Voir le catalogue, bouton Gérer le dépôt et QR">
      <div className="border-b border-line px-5 py-3 font-mono text-[11.5px] text-muted">De : {ATELIER} · À : contact@maison-garance.fr</div>
      <div className="px-5 py-6 sm:px-7">
        <div className="flex items-center gap-3"><Monogram size={32} /><p className="text-[15px] font-medium">{ATELIER}</p></div>
        <p className="mt-5 text-[19px] font-medium tracking-tight">23 pièces de l’{ATELIER} chez {SHOP}</p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink/65">Bonjour Garance, voici le catalogue des pièces déposées aujourd’hui. À bientôt !</p>
        <div className="mt-4 grid grid-cols-3 gap-1.5">
          {['lagon-1', 'lien-d-or-1', 'envol-1', 'etoile-1', 'maillon-1', 'ecume-1'].map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p} src={img(p)} alt="" width={200} height={200} loading="lazy" className="aspect-square w-full object-cover" />
          ))}
        </div>
        <p className="mt-5"><span className="inline-block px-4 py-2.5 text-[13.5px] text-white" style={{ background: ACCENT }}>Voir le catalogue</span></p>
        <div className="mt-5 flex items-center gap-4 border border-dashed p-4" style={{ borderColor: `${ACCENT}80` }}>
          <div className="flex-1">
            <p className="text-[13.5px] font-medium">Gestion du dépôt</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink/60">Pour indiquer une vente, suivre l’échéance, imprimer votre fiche d’accès.</p>
            <p className="mt-3"><span className="inline-block border px-3.5 py-2 text-[12.5px]" style={{ borderColor: ACCENT, color: ACCENT }}>Gérer le dépôt</span></p>
            <p className="mt-2 font-mono text-[10.5px] text-muted">Lien personnel, ne pas transférer</p>
          </div>
          <MockQr size={84} />
        </div>
        <p className="mt-5 font-mono text-[10.5px] text-muted">Envoyé avec OrfèSync</p>
      </div>
    </div>
  );
}

/** Maquette de la fiche d'accès A4 (usage interne de la boutique). */
function AccessSheetMock() {
  return (
    <div className="mx-auto aspect-[210/297] w-full max-w-[300px] border border-line bg-white p-6 shadow-[8px_10px_0_-1px_oklch(0.36_0.12_20/0.08)]" role="img" aria-label="Maquette : fiche d’accès imprimable avec un grand QR vers la page de gestion">
      <div className="flex items-center gap-2"><Monogram size={24} /><p className="text-[12px] font-medium">{ATELIER}</p></div>
      <p className="mt-4 text-[13px] font-medium">Dépôt n° 7 · {SHOP}</p>
      <p className="text-[11px] text-ink/55">Échéance : 15 février</p>
      <div className="mt-5 flex justify-center"><MockQr size={132} seed={19} /></div>
      <p className="mt-5 text-center text-[11.5px] leading-snug">Une pièce vendue ?<br /><strong className="font-medium">Scannez, touchez « Vendue ».</strong></p>
      <p className="mt-5 border-t border-dashed border-line pt-2 text-center font-mono text-[9px] text-muted">Document interne, ne pas afficher en boutique</p>
    </div>
  );
}

export const metadata: Metadata = pageMeta({ path: PATH, title: TITLE, description: DESCRIPTION });

export default function DepositCatalogue() {
  return (
    <>
      <JsonLd data={{ ...webPageLd(PATH, TITLE, DESCRIPTION), primaryImageOfPage: { '@type': 'ImageObject', url: abs('/demo/lien-d-or-1.webp') } }} />
      <PageHero eyebrow="catalogue de dépôt" aside="à vos couleurs" title={<>Envoyez à vos boutiques un catalogue <span className="text-garnet-600">qui donne envie.</span></>} intro="Vos pièces en dépôt, présentées comme dans une belle boutique en ligne : photos, déclinaisons, prix publics, à vos couleurs. La boutique les montre à ses vendeuses et à ses clientes, et indique ses ventes d’un geste sur une page privée." />
      <Breadcrumbs items={[{ name: 'Fonctionnalités', path: '/fonctionnalites' }, { name: 'Confiés', path: '/fonctionnalites/confies-portail' }, { name: 'Catalogue de dépôt' }]} className="wrap -mt-8 mb-12" />

      <section className="wrap">
        <CatalogueMock />
        <p className="mt-4 font-mono text-[12px] text-muted">Maquette · atelier et boutique fictifs · photos libres de droits (CC0)</p>
      </section>

      <Section>
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <Note rotate={-2}>le catalogue public</Note>
            <H2 className="mt-5">Votre atelier, pas un tableau.</H2>
            <ul className="mt-8 space-y-4 text-[16px] leading-relaxed text-ink/75">
              {[
                'Votre logo et votre couleur : le catalogue est à votre image, pas à celle d’OrfèSync.',
                'Une carte par modèle : grandes photos (jusqu’à dix), collection, prix public, déclinaisons disponibles.',
                'Une fiche par modèle : galerie, description, tailles, métal et titre, finition, prix.',
                'Filtres par collection, type de bijou et métal ; vue liste pour les inventaires ; impression ou PDF en un clic.',
                'Une pièce vendue sort du catalogue toute seule.',
              ].map((t) => <li key={t} className="flex gap-3"><Check className="mt-1 size-4 shrink-0 text-garnet-600" strokeWidth={2} />{t}</li>)}
            </ul>
          </div>
          <div>
            <Note rotate={-2}>la page de gestion</Note>
            <H2 className="mt-5">Une vente, un geste.</H2>
            <p className="mt-6 text-[16px] leading-relaxed text-ink/75">La gérante a sa propre page, privée : toutes les pièces du dépôt, l’échéance, ce qui est vendu. Une pièce part ? Elle touche « Vendue ». <strong className="font-medium text-ink">Vous recevez un e-mail</strong>, et la vente arrive dans votre stock et votre relevé. Une erreur s’annule pendant 24 heures.</p>
            <div className="mt-8"><GestionMock /></div>
          </div>
        </div>
      </Section>

      <Section className="pt-0">
        <Note rotate={-2}>l’envoi</Note>
        <H2 className="mt-5 max-w-[20ch]">Un e-mail soigné, une fiche à garder près de la caisse.</H2>
        <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1.25fr_1fr]">
          <MailMock />
          <div>
            <ul className="space-y-5 text-[15.5px] leading-relaxed text-ink/75">
              <li><strong className="font-medium text-ink">Deux boutons.</strong> « Voir le catalogue », à partager avec toute l’équipe ; « Gérer le dépôt », pour la gérante seulement, avec son QR.</li>
              <li><strong className="font-medium text-ink">Vos photos en mosaïque</strong> pour donner envie de cliquer, votre nom en expéditeur, et les réponses qui arrivent chez vous.</li>
              <li><strong className="font-medium text-ink">Aperçu avant envoi.</strong> Vous voyez l’e-mail et le catalogue exactement comme la boutique les verra, sans rien publier.</li>
              <li><strong className="font-medium text-ink">La fiche d’accès imprimable :</strong> une page A4 avec un grand QR vers la page de gestion, à ranger près de la caisse ou dans le classeur des dépôts.</li>
            </ul>
            <div className="mt-10"><AccessSheetMock /></div>
          </div>
        </div>
      </Section>

      <Section className="pt-0">
        <div className="sheet-garnet grain grid gap-10 p-8 sm:p-12 lg:grid-cols-2">
          <div>
            <Note dark rotate={-2}>ce qui reste chez vous</Note>
            <h2 className="display mt-5 text-[36px] text-white sm:text-[48px]">Jamais vos coûts, jamais votre prix pro.</h2>
            <p className="mt-5 text-[16px] leading-relaxed text-white/75">Le catalogue montre ce que la cliente verrait en boutique, rien de plus. Les pages ne sont pas indexées, leur lien ne se devine pas, et elles disparaissent à la clôture du dépôt.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[12px] tracking-wider text-white/60 uppercase">Publié</p>
              <ul className="mt-3 space-y-2 text-[15px] text-white/90">{['Photos et description', 'Déclinaisons, métal et titre', 'Prix public', 'Pièces en boutique'].map((t) => <li key={t}>+ {t}</li>)}</ul>
            </div>
            <div>
              <p className="font-mono text-[12px] tracking-wider text-white/60 uppercase">Jamais publié</p>
              <ul className="mt-3 space-y-2 text-[15px] text-white/90">{['Coût de revient', 'Prix pro et commission', 'Vos autres boutiques', 'Vos clientes'].map((t) => <li key={t}>— {t}</li>)}</ul>
            </div>
          </div>
        </div>
      </Section>

      <Section className="pt-0">
        <div className="grid gap-10 border-t border-line pt-14 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <Note rotate={-2}>pour les boutiques</Note>
            <H2 className="mt-5">Côté boutique, rien à installer.</H2>
          </div>
          <div>
            <p className="text-[16.5px] leading-relaxed text-ink/75">Pas de compte, pas de mot de passe, rien à payer : deux liens, et la liste des pièces est toujours à jour. Les vendeuses retrouvent une pièce d’un coup d’œil, la gérante indique ses ventes depuis la caisse ou son téléphone, et les relevés arrivent tout prêts.</p>
            <Link href="/boutiques" className="group mt-6 inline-flex items-center gap-2 text-[15px] text-garnet-600 hover:text-garnet-800">Vous tenez une boutique ? Tout ce qui change pour vous <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} /></Link>
            <p className="mt-6 text-[14.5px] text-muted">Le catalogue fait partie des <Link href="/fonctionnalites/confies-portail" className="underline underline-offset-4 hover:text-garnet-600">confiés et du portail boutique</Link>. Pour organiser vos dépôts, lisez aussi notre guide <Link href="/ressources/depot-vente-bijoux-boutique" className="underline underline-offset-4 hover:text-garnet-600">dépôt-vente de bijoux en boutique</Link>.</p>
          </div>
        </div>
      </Section>

      <FaqFolder tab="Catalogue" items={FAQ} />

      <Section className="text-center">
        <CTA href={SIGNUP_URL}>Essayer gratuitement</CTA>
        <p className="mt-5 text-[14px] text-muted">Sans carte bancaire · voyez le catalogue avec l’atelier d’exemple · <Link href="/tarifs" className="underline-offset-4 hover:text-garnet-600 hover:underline">9 € par mois, tout inclus</Link></p>
      </Section>
    </>
  );
}
