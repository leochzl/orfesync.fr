/** Éléments communs du thème capobianco (affichage seul). */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { SiteContent, SiteImage, TextBlock } from '@orfesync/site-kit';
import { RichText, SiteImg, srcSet } from '@/core/components';
import type { ProductCard } from '@/core/views';

/** Logo sur fond sombre : version blanche si fournie, sinon logo rendu blanc (logos monochromes), sinon le nom. */
export function Logo({ brand, size = 'md', onLight }: { brand: SiteContent['brand']; size?: 'sm' | 'md' | 'lg'; onLight?: boolean }) {
  const img: SiteImage | undefined = onLight ? brand.logo ?? brand.logoOnDark : brand.logoOnDark ?? brand.logo;
  const whiten = !onLight && !brand.logoOnDark && !!brand.logo;
  const invert = onLight && !brand.logo && !!brand.logoOnDark;
  if (img) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={img.url} alt={brand.name} className={`cap-logo cap-logo--${size}${whiten ? ' cap-logo--whiten' : ''}${invert ? ' cap-logo--darken' : ''}`} decoding="async" {...(img.w && img.h ? { width: img.w, height: img.h } : {})} {...(srcSet(img) ? { srcSet: srcSet(img), sizes: size === 'sm' ? '220px' : '480px' } : {})} />
    );
  }
  return <span className={`cap-wordmark cap-wordmark--${size}`}>{brand.name}</span>;
}

/**
 * Photo de fond du site (héros de l'accueil) : fixe, plein écran, même cadrage sur toutes les pages ; on la voit
 * à travers la scène de chaque page (stage.tsx).
 */
export function Backdrop({ image, eager }: { image?: SiteImage; eager?: boolean }) {
  return (
    <div className={`cap-backdrop${image ? '' : ' cap-backdrop--bare'}`} aria-hidden="true">
      {image && <SiteImg image={image} className="cap-backdrop__img" sizes="100vw" alt="" {...(eager ? { eager: true } : {})} />}
      <div className="cap-backdrop__veil" />
    </div>
  );
}

export function Eyebrow({ children, as: Tag = 'p' }: { children: ReactNode; as?: 'p' | 'span' | 'h2' }) {
  return <Tag className="cap-eyebrow">{children}</Tag>;
}

export function Prose({ blocks, dropCap, className }: { blocks: TextBlock[]; dropCap?: boolean; className?: string }) {
  return (
    <div className={`cap-prose${className ? ` ${className}` : ''}`}>
      <RichText blocks={blocks} dropCap={dropCap} classes={{ first: 'cap-dropcap', quote: 'cap-pullquote' }} />
    </div>
  );
}

const TILE_SIZES = '(min-width: 1200px) 25vw, (min-width: 768px) 33vw, 50vw';
const LARGE_SIZES = '(min-width: 1000px) 38vw, (min-width: 640px) 50vw, 100vw';

export function ProductTile({ p, priority, showPrice = true, large }: { p: ProductCard; priority?: boolean; showPrice?: boolean; large?: boolean }) {
  const sizes = large ? LARGE_SIZES : TILE_SIZES;
  return (
    <li className={`cap-tile${p.soldOut ? ' is-soldout' : ''}`}>
      <Link href={p.href} className="cap-tile__link">
        <div className="cap-tile__media">
          {p.image ? <SiteImg image={p.image} ratio={large ? '1/1' : '4/5'} className="cap-tile__img" eager={priority} alt={p.image.alt ?? p.name} sizes={sizes} /> : <div className="cap-tile__placeholder" aria-hidden="true" />}
          {p.hoverImage && <SiteImg image={p.hoverImage} ratio={large ? '1/1' : '4/5'} className="cap-tile__img cap-tile__img--hover" sizes={sizes} alt="" />}
          <div className="cap-tile__badges">
            {p.soldOut ? <span className="cap-badge">Épuisé</span> : p.isUnique ? <span className="cap-badge cap-badge--light">Pièce unique</span> : p.isNew ? <span className="cap-badge cap-badge--light">Nouveau</span> : null}
          </div>
        </div>
        <div className="cap-tile__meta">
          <span className="cap-tile__name">{p.name}</span>
          {showPrice && (
            <span className="cap-tile__price">
              {p.priceVaries && <span className="cap-tile__from">À partir de </span>}
              {p.priceLabel}
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}

/** `large` : boutique, deux grandes images carrées par ligne. */
export function ProductGrid({ products, priorityCount = 0, showPrice, dense, large }: { products: ProductCard[]; priorityCount?: number; showPrice?: boolean; dense?: boolean; large?: boolean }) {
  if (!products.length) return <p className="cap-empty">Aucune pièce pour le moment. Revenez bientôt : l’atelier travaille.</p>;
  return (
    <ul className={`cap-grid${dense ? ' cap-grid--dense' : ''}${large ? ' cap-grid--large' : ''}`}>
      {products.map((p, i) => <ProductTile key={p.id} p={p} priority={i < priorityCount} {...(showPrice === false ? { showPrice: false } : {})} {...(large ? { large: true } : {})} />)}
    </ul>
  );
}

export function PageHead({ eyebrow, title, lead, tone = 'light', children }: { eyebrow?: string; title: string; lead?: string; tone?: 'dark' | 'cream' | 'light'; children?: ReactNode }) {
  return (
    <header className={`cap-pagehead cap-tone-${tone}`}>
      <div className="cap-wrap">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="cap-pagehead__title">{title}</h1>
        {lead && <p className="cap-pagehead__lead">{lead}</p>}
        {children}
      </div>
    </header>
  );
}

export function ArrowLink({ href, children, light }: { href: string; children: ReactNode; light?: boolean }) {
  return (
    <Link href={href} className={`cap-arrow${light ? ' cap-arrow--light' : ''}`}>
      <span>{children}</span>
      <svg aria-hidden="true" viewBox="0 0 24 10" width="24" height="10"><path d="M0 5h22M18 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
    </Link>
  );
}

/** « https://www.instagram.com/atelier/ » → « @atelier ». */
export function instagramHandle(url: string | undefined): string | null {
  if (!url) return null;
  const m = /instagram\.com\/([A-Za-z0-9._]+)/.exec(url);
  return m ? `@${m[1]}` : null;
}

export function InstagramIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
