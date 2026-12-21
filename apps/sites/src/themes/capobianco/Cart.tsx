'use client';
/** Page panier : lignes et récapitulatif côte à côte (logique commune avec le panneau : cart-flow.tsx). */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { CartProps } from '@/core/theme';
import { CartLines, CartSummary, useCartFlow } from './cart-flow';
import { Stage } from './stage';

export function Cart({ site }: CartProps) {
  const flow = useCartFlow({ countries: site.countries, canSell: site.canSell });

  if (!flow.ready) return <CartShell><p className="cap-muted">Chargement du panier…</p></CartShell>;
  if (flow.empty) {
    return (
      <CartShell>
        <p className="cap-cart__empty">Votre panier est vide.</p>
        <Link href="/shop" className="cap-btn">Voir la boutique</Link>
      </CartShell>
    );
  }
  return (
    <CartShell>
      <div className="cap-cart">
        <CartLines flow={flow} />
        <aside className="cap-cart__summary" aria-label="Récapitulatif">
          <CartSummary flow={flow} idPrefix="cart" />
        </aside>
      </div>
    </CartShell>
  );
}

function CartShell({ children }: { children: ReactNode }) {
  return (
    <>
      <Stage />
      <header className="cap-pagehead cap-tone-light"><div className="cap-wrap"><h1 className="cap-pagehead__title">Panier</h1></div></header>
      <section className="cap-section cap-section--flush cap-tone-light"><div className="cap-wrap">{children}</div></section>
    </>
  );
}
