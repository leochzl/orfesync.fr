'use client';
/** Fiche produit : choix déclinaison / quantité / ajout au panier (la galerie est dans gallery.tsx). */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useCart, useContactForm } from '@/core/cart';
import type { VariantView } from '@/core/views';

export function BuyBox({ product, variants, purchasable, archived }: { product: { slug: string; name: string }; variants: VariantView[]; purchasable: boolean; archived: boolean }) {
  const { add, lines } = useCart();
  const firstAvailable = variants.find((v) => v.available > 0) ?? variants[0];
  const [variantId, setVariantId] = useState(firstAvailable?.id ?? '');
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [asking, setAsking] = useState(false);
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
    <>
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
        <div className="cap-buy__soldout">
          <p>Épuisé{multi ? ' dans ce choix' : ''}. L’atelier peut la fabriquer à nouveau pour vous.</p>
          <button type="button" className="cap-btn cap-btn--block" onClick={() => setAsking(true)}>Demander une fabrication</button>
        </div>
      )}
    </form>
    <MakeRequest open={asking} onClose={() => setAsking(false)} product={product} variant={multi ? variant : undefined} />
    </>
  );
}

/** Fenêtre « Demander une fabrication » : e-mail à l'atelier via /api/contact (produit et déclinaison retrouvés côté serveur). */
function MakeRequest({ open, onClose, product, variant }: { open: boolean; onClose: () => void; product: { slug: string; name: string }; variant?: VariantView }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { state, error, submit } = useContactForm();
  const piece = `${product.name}${variant ? ` (${variant.size ?? variant.label})` : ''}`;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="cap-modal"
      aria-labelledby="mr-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="cap-modal__panel">
        <div className="cap-modal__head">
          <h2 id="mr-title" className="cap-modal__title">Demander une fabrication</h2>
          <button type="button" className="cap-drawer__close" onClick={onClose} aria-label="Fermer">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </div>
        {state === 'sent' ? (
          <div className="cap-form__done" role="status">
            <p className="cap-h3">Demande envoyée.</p>
            <p>Merci ! L’atelier vous répond par e-mail pour vous dire si et quand {product.name} peut être refaite.</p>
            <button type="button" className="cap-btn" onClick={onClose}>Fermer</button>
          </div>
        ) : (
          <form className="cap-form" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
            <p className="cap-modal__piece">{piece}</p>
            <input type="hidden" name="product" value={product.slug} />
            <input type="hidden" name="variant" value={variant?.id ?? ''} />
            <div className="cap-field">
              <label htmlFor="mr-name">Nom</label>
              <input id="mr-name" name="name" type="text" autoComplete="name" required maxLength={120} />
            </div>
            <div className="cap-field">
              <label htmlFor="mr-email">E-mail</label>
              <input id="mr-email" name="email" type="email" autoComplete="email" inputMode="email" required maxLength={200} />
            </div>
            <div className="cap-field">
              <label htmlFor="mr-message">Message</label>
              <textarea id="mr-message" name="message" rows={4} required maxLength={5000} defaultValue={`Bonjour, j’aimerais savoir s’il est possible de fabriquer à nouveau ${piece}, et dans quel délai.`} />
            </div>
            <div className="cap-hp" aria-hidden="true">
              <label htmlFor="mr-website">Site web</label>
              <input id="mr-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
            </div>
            {error && <p className="cap-form__error" role="alert">{error}</p>}
            <button type="submit" className="cap-btn cap-btn--block" disabled={state === 'sending'}>{state === 'sending' ? 'Envoi…' : 'Envoyer la demande'}</button>
            <p className="cap-form__legal">Votre demande est transmise par e-mail à l’atelier, sans engagement ; elle n’est pas conservée par le site.</p>
          </form>
        )}
      </div>
    </dialog>
  );
}
