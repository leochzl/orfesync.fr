'use client';
/**
 * Panier du thème, partagé par la page /panier et le panneau latéral : lignes, quantités bornées par la
 * disponibilité, livraison, totaux (calculés par le serveur), paiement. Aucun prix n'est calculé ici.
 */
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { formatPrice } from '@orfesync/site-kit';
import { useCart, useCartQuote, useCheckout } from '@/core/cart';
import { typo } from '@/core/text';

export interface CartSite { countries: { code: string; label: string }[]; canSell: boolean }

export function useCartFlow(site: CartSite) {
  const [country, setCountry] = useState(site.countries[0]?.code ?? 'FR');
  const [methodId, setMethodId] = useState<string | undefined>();
  const q = useCartQuote({ country, ...(methodId ? { methodId } : {}) });
  const checkout = useCheckout();

  // Mode de livraison : garder le choix s'il reste proposé, sinon le premier.
  const options = q.quote?.options ?? [];
  useEffect(() => {
    if (!options.length) return;
    if (!methodId || !options.some((o) => o.id === methodId)) setMethodId(options[0]!.id);
  }, [options, methodId]);

  const t = q.quote?.totals;
  const messages = (q.quote?.messages ?? []).filter((m) => m !== 'Choisissez un mode de livraison.' || !!methodId);
  const blocking = !!q.quote && (q.quote.totals.errors.some((e) => e.kind !== 'shipping') || !t?.shipping);
  const canPay = !!q.quote && !blocking && !q.loading && !checkout.pending && !!methodId;
  const pay = () => methodId && checkout.submit({ methodId, country });
  return { ...q, site, country, setCountry, methodId, setMethodId, options, t, messages, blocking, checkout, canPay, pay };
}

export type CartFlow = ReturnType<typeof useCartFlow>;

export function CartLines({ flow, compact, onNavigate }: { flow: CartFlow; compact?: boolean; onNavigate?: () => void }) {
  const { setQty, remove } = useCart();
  const { quote, loading, error, t } = flow;
  return (
    <section aria-label="Articles" className={`cap-cart__lines${compact ? ' is-compact' : ''}`}>
      {!quote && loading && <p className="cap-muted">Mise à jour…</p>}
      {error && <p className="cap-form__error" role="alert">{error}</p>}
      <ul>
        {t?.lines.map((l) => {
          const avail = quote?.avail[l.variantId] ?? 0;
          const href = quote?.links[l.productId] ?? '/shop';
          return (
            <li key={l.variantId} className="cap-line">
              <Link href={href} className="cap-line__media" tabIndex={-1} aria-hidden="true" onClick={onNavigate}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.image ? <img src={l.image} alt="" loading="lazy" decoding="async" width={120} height={150} /> : <span className="cap-tile__placeholder" />}
              </Link>
              <div className="cap-line__body">
                <Link href={href} className="cap-line__name" onClick={onNavigate}>{typo(l.name)}</Link>
                {l.variantLabel && <p className="cap-line__variant">{l.variantLabel}</p>}
                {l.qty > 1 && <p className="cap-line__unit">{formatPrice(l.unitCents)} l’unité</p>}
                {avail < l.qty && <p className="cap-line__warn">{avail ? `Plus que ${avail} disponible${avail > 1 ? 's' : ''}.` : 'Cette pièce vient de partir.'}</p>}
                <div className="cap-line__actions">
                  {(avail > 1 || l.qty > 1) && (
                    <div className="cap-qty cap-qty--sm" role="group" aria-label={`Quantité de ${typo(l.name)}`}>
                      <button type="button" onClick={() => setQty(l.variantId, l.qty - 1)} disabled={l.qty <= 1} aria-label="Retirer une pièce">−</button>
                      <output aria-live="polite">{l.qty}</output>
                      <button type="button" onClick={() => setQty(l.variantId, l.qty + 1)} disabled={l.qty >= avail} aria-label="Ajouter une pièce">+</button>
                    </div>
                  )}
                  <button type="button" className="cap-linkbtn" onClick={() => remove(l.variantId)}>Retirer</button>
                </div>
              </div>
              <p className="cap-line__total">{formatPrice(l.unitCents * l.qty)}</p>
            </li>
          );
        })}
      </ul>
      {quote?.totals.errors.map((e) => (
        e.kind === 'unknown' && <p key={e.variantId} className="cap-line__warn">Un article n’est plus en vente. <button type="button" className="cap-linkbtn" onClick={() => remove(e.variantId)}>Le retirer</button></p>
      ))}
    </section>
  );
}

export function CartSummary({ flow, idPrefix, children }: { flow: CartFlow; idPrefix: string; children?: ReactNode }) {
  const { site, country, setCountry, options, methodId, setMethodId, quote, t, messages, checkout, canPay, pay } = flow;
  return (
    <>
      {site.countries.length > 1 && (
        <div className="cap-field">
          <label htmlFor={`${idPrefix}-country`}>Pays de livraison</label>
          <select id={`${idPrefix}-country`} value={country} onChange={(e) => setCountry(e.target.value)}>
            {site.countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
        </div>
      )}
      <fieldset className="cap-ship">
        <legend className="cap-eyebrow">Livraison</legend>
        {options.map((o) => (
          <label key={o.id} className="cap-ship__opt">
            <input type="radio" name={`${idPrefix}-ship`} value={o.id} checked={methodId === o.id} onChange={() => setMethodId(o.id)} />
            <span className="cap-ship__label">{o.label}{o.delay && <small>{o.delay}</small>}</span>
            <span className="cap-ship__price">{o.finalCents === 0 ? 'Offert' : formatPrice(o.finalCents)}</span>
          </label>
        ))}
        {quote && !options.length && <p className="cap-muted">Aucun mode de livraison pour ce panier : écrivez à l’atelier.</p>}
      </fieldset>
      <dl className="cap-totals">
        <div><dt>Sous-total</dt><dd>{t ? formatPrice(t.subtotalCents) : '—'}</dd></div>
        <div><dt>Livraison</dt><dd>{t?.shipping ? (t.shippingCents ? formatPrice(t.shippingCents) : 'Offerte') : '—'}</dd></div>
        <div className="cap-totals__grand"><dt>Total</dt><dd>{t ? formatPrice(t.totalCents) : '—'}</dd></div>
      </dl>
      {messages.length > 0 && <ul className="cap-form__error" role="alert">{messages.map((m) => <li key={m}>{m}</li>)}</ul>}
      {checkout.error && <p className="cap-form__error" role="alert">{checkout.error}</p>}
      {site.canSell ? (
        <button type="button" className="cap-btn cap-btn--block" disabled={!canPay} onClick={pay}>
          {checkout.pending ? 'Redirection vers le paiement…' : 'Commander'}
        </button>
      ) : (
        <p className="cap-notice">Le paiement en ligne n’est pas encore ouvert. <Link href="/contact">Écrivez à l’atelier</Link> pour réserver ces pièces.</p>
      )}
      {children}
      <p className="cap-cart__secure">Paiement sécurisé par Stripe. Adresse et téléphone demandés à l’étape suivante.</p>
    </>
  );
}

/** Picto du panier : sac à anse fine, dans le trait du logo. */
export function BagIcon() {
  return (
    <svg className="cap-bag" aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round">
      <path d="M5.2 8.6h13.6l-1.1 11.6a.9.9 0 0 1-.9.8H7.2a.9.9 0 0 1-.9-.8z" />
      <path d="M8.9 10.6V7.1a3.1 3.1 0 0 1 6.2 0v3.5" strokeLinecap="round" />
    </svg>
  );
}
