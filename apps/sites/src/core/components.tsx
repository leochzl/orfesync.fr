/** Composants techniques du cœur, sans style propre : images, texte riche, polices de l'atelier, données structurées. */
import type { CSSProperties, ReactNode } from 'react';
import type { SiteContent, SiteFont, SiteImage, TextBlock } from '@orfesync/site-kit';

/**
 * Image d'atelier (adresse publique, CDN externe) : `<img>` simple, chargement différé, ratio réservé pour éviter
 * les sauts de mise en page. `ratio` impose le cadre (« 4/5 ») ; sinon les dimensions connues de l'image.
 */
const SQ_WIDTHS = [300, 500, 750, 1000, 1500, 2500];
/**
 * Tailles proposées au navigateur : le CDN Squarespace (images reprises d'un ancien site) redimensionne à la volée
 * (`?format=750w`) ; les photos OrfèSync sont déjà optimisées (1500 px) et servies telles quelles.
 */
/** Adresse de la photo à pleine résolution (vue agrandie) : l'original du CDN Squarespace, sinon l'adresse telle quelle. */
export function fullSrc(image: SiteImage): string {
  try {
    const u = new URL(image.url);
    if (u.hostname !== 'images.squarespace-cdn.com') return image.url;
    u.searchParams.delete('format');
    return u.toString();
  } catch { return image.url; }
}

export function srcSet(image: SiteImage): string | undefined {
  let u: URL;
  try { u = new URL(image.url); } catch { return undefined; }
  if (u.hostname !== 'images.squarespace-cdn.com') return undefined;
  const widths = image.w ? SQ_WIDTHS.filter((w) => w < image.w!) : SQ_WIDTHS;
  return widths.map((w) => { const x = new URL(u); x.searchParams.set('format', `${w}w`); return `${x.toString()} ${w}w`; }).join(', ') || undefined;
}

export function SiteImg({ image, ratio, className, sizes, eager, loading, alt, style }: { image: SiteImage; ratio?: string; className?: string; sizes?: string; eager?: boolean; /** Force le chargement (photo voisine d'un carrousel) sans priorité haute. */ loading?: 'eager' | 'lazy'; alt?: string; style?: CSSProperties }) {
  const aspect = ratio ?? (image.w && image.h ? `${image.w}/${image.h}` : undefined);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.url}
      alt={alt ?? image.alt ?? ''}
      loading={loading ?? (eager ? 'eager' : 'lazy')}
      decoding="async"
      {...(eager ? { fetchPriority: 'high' as const } : {})}
      {...(image.w && image.h ? { width: image.w, height: image.h } : {})}
      {...(srcSet(image) ? { srcSet: srcSet(image), sizes: sizes ?? '100vw' } : sizes ? { sizes } : {})}
      className={className}
      style={{ ...(aspect ? { aspectRatio: aspect } : {}), objectFit: 'cover', ...style }}
    />
  );
}

/** Texte riche (paragraphes, intertitres, citations, listes) ; `classes` permet au thème de styler chaque bloc. */
export function RichText({ blocks, classes = {}, dropCap }: { blocks: TextBlock[]; classes?: Partial<Record<'p' | 'h' | 'quote' | 'list' | 'first', string>>; dropCap?: boolean }) {
  let firstP = true;
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case 'h':
            return <h2 key={i} className={classes.h}>{b.text}</h2>;
          case 'quote':
            return <blockquote key={i} className={classes.quote}><p>{b.text}</p></blockquote>;
          case 'list':
            return <ul key={i} className={classes.list}>{b.items.map((it, j) => <li key={j}>{it}</li>)}</ul>;
          default: {
            // Lettrine seulement si le paragraphe commence par deux lettres (« L’atelier » : l’apostrophe suivrait la lettrine).
            const first = dropCap && firstP && /^\p{L}\p{L}/u.test(b.text);
            firstP = false;
            return <p key={i} className={[classes.p, first ? classes.first : undefined].filter(Boolean).join(' ') || undefined}>{b.text}</p>;
          }
        }
      })}
    </>
  );
}

const cssString = (s: string) => `"${s.replace(/["\\\n\r<>]/g, '')}"`;
const cssUrl = (s: string) => `url("${s.replace(/["\\\n\r<>]/g, encodeURIComponent)}")`;

/** @font-face des polices fournies par l'atelier (fichiers dont il détient la licence) ; remplacent celles du thème. */
export function customFontCss(fonts: SiteContent['brand']['fonts']): string {
  if (!fonts) return '';
  const faces: string[] = [];
  const vars: string[] = [];
  const add = (role: 'heading' | 'body' | 'ui', f: SiteFont | undefined) => {
    if (!f?.files?.length) return;
    for (const file of f.files) {
      const fmt = /\.woff2(\?|$)/i.test(file.url) ? 'woff2' : /\.woff(\?|$)/i.test(file.url) ? 'woff' : /\.otf(\?|$)/i.test(file.url) ? 'opentype' : 'truetype';
      faces.push(`@font-face{font-family:${cssString(f.family)};src:${cssUrl(file.url)} format("${fmt}");font-weight:${file.weight ?? 400};font-style:${file.style ?? 'normal'};font-display:swap}`);
    }
    vars.push(`--font-${role}:${cssString(f.family)},var(--theme-font-${role})`);
  };
  add('heading', fonts.heading);
  add('body', fonts.body);
  add('ui', fonts.ui);
  return faces.length ? `${faces.join('')}html[data-theme]{${vars.join(';')}}` : '';
}

/** Couleur d'accent de l'atelier (#rrggbb, déjà contrôlée par site-kit). */
export function accentCss(accent: string | undefined): string {
  return accent && /^#[0-9a-f]{6}$/i.test(accent) ? `html[data-theme]{--accent:${accent}}` : '';
}

/** Données structurées JSON-LD (échappées pour un <script>). */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

/** Lien externe sûr. */
export function ExternalLink({ href, children, className, label }: { href: string; children: ReactNode; className?: string; label?: string }) {
  return <a href={href} className={className} target="_blank" rel="noopener noreferrer" {...(label ? { 'aria-label': label } : {})}>{children}</a>;
}
