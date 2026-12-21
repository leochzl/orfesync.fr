'use client';
/** Fiche produit : galerie (défilement tactile, vignettes) et choix déclinaison / quantité / ajout au panier. */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { SiteImage } from '@orfesync/site-kit';
import { useCart } from '@/core/cart';
import { SiteImg } from '@/core/components';
import type { VariantView } from '@/core/views';

export function Gallery({ images, name }: { images: SiteImage[]; name: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setCurrent(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };

  if (!images.length) return <div className="cap-gallery-main cap-tile__placeholder" aria-hidden="true" />;
  return (
    <div className="cap-pgallery">
      <div ref={track} className="cap-pgallery__track" tabIndex={0} aria-label={`Photos de ${name}`} role="region">
        {images.map((img, i) => (
          <figure key={img.url} className="cap-pgallery__slide" aria-label={`Photo ${i + 1} sur ${images.length}`}>
            <SiteImg image={img} ratio="4/5" eager={i === 0} alt={img.alt ?? (i === 0 ? name : `${name}, photo ${i + 1}`)} sizes="(min-width: 900px) 55vw, 100vw" />
          </figure>
        ))}
      </div>
      {images.length > 1 && (
        <>
          <div className="cap-pgallery__dots" aria-hidden="true">
            {images.map((_, i) => <span key={i} className={i === current ? 'is-on' : ''} />)}
          </div>
          <ul className="cap-pgallery__thumbs">
            {images.map((img, i) => (
              <li key={img.url}>
                <button type="button" onClick={() => go(i)} aria-label={`Voir la photo ${i + 1}`} aria-current={i === current ? 'true' : undefined} className="cap-pgallery__thumb">
                  <SiteImg image={img} ratio="1/1" sizes="80px" alt="" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function BuyBox({ variants, purchasable, archived }: { variants: VariantView[]; purchasable: boolean; archived: boolean }) {
  const { add, lines } = useCart();
  const firstAvailable = variants.find((v) => v.available > 0) ?? variants[0];
  const [variantId, setVariantId] = useState(firstAvailable?.id ?? '');
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const variant = variants.find((v) => v.id === variantId) ?? firstAvailable;
  const inCart = lines.find((l) => l.variantId === variant?.id)?.qty ?? 0;
  const max = Math.max(0, (variant?.available ?? 0) - inCart);
  const multi = variants.length > 1;

  useEffect(() => {
    setQty((q) => Math.max(1, Math.min(q, max || 1)));
  }, [max]);

  if (archived) return <p className="cap-buy__note">Cette pièce appartient à une collection passée : elle n’est plus en vente.</p>;
  if (!variant) return null;

  return (
    <form
      className="cap-buy"
      onSubmit={(e) => {
        e.preventDefault();
        if (!max) return;
        add(variant.id, qty, variant.available);
        setAdded(true);
      }}
    >
      {multi && (
        <fieldset className="cap-buy__variants">
          <legend className="cap-eyebrow">{variants.every((v) => v.size) ? 'Taille' : 'Choix'}</legend>
          <div className="cap-buy__options">
            {variants.map((v) => (
              <label key={v.id} className={`cap-option${v.available <= 0 ? ' is-out' : ''}`}>
                <input type="radio" name="variant" value={v.id} checked={v.id === variant.id} onChange={() => { setVariantId(v.id); setAdded(false); }} />
                <span>{v.size ?? v.label}</span>
                {v.available <= 0 && <span className="cap-sr"> (épuisé)</span>}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <p className="cap-buy__price" aria-live="polite">{variant.priceLabel}</p>
      {variant.available > 0 && variant.available <= 3 && <p className="cap-buy__stock">{variant.available === 1 ? 'Dernière pièce disponible' : `Plus que ${variant.available} pièces`}</p>}
      {purchasable && variant.available > 0 ? (
        <>
          {variant.available > 1 && (
            <div className="cap-qty" role="group" aria-label="Quantité">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Retirer une pièce">−</button>
              <output aria-live="polite">{qty}</output>
              <button type="button" onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={qty >= max} aria-label="Ajouter une pièce">+</button>
            </div>
          )}
          <button type="submit" className="cap-btn cap-btn--block" disabled={!max}>
            {max ? 'Ajouter au panier' : 'Déjà dans votre panier'}
          </button>
          <p className="cap-buy__added" role="status">
            {added && <>Ajouté au panier. <Link href="/panier">Voir le panier</Link></>}
          </p>
        </>
      ) : (
        <p className="cap-buy__soldout">Épuisé{multi ? ' dans ce choix' : ''}. <Link href="/contact">Écrire à l’atelier</Link> pour une prochaine fabrication.</p>
      )}
    </form>
  );
}
