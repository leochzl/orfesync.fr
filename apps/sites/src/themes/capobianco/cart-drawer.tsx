'use client';
/**
 * Panneau du panier : glisse depuis la droite au clic sur le sac (événement `cap:cart`) et après chaque ajout.
 * Lignes, livraison, total et paiement directement depuis le panneau. Échap, clic sur le voile ou ✕ : fermer.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/core/cart';
import { CartLines, CartSummary, useCartFlow, type CartSite } from './cart-flow';

export const OPEN_CART = 'cap:cart';
export const openCart = () => window.dispatchEvent(new Event(OPEN_CART));

export function CartDrawer({ site }: { site: CartSite }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { count, lastAdded } = useCart();
  const flow = useCartFlow(site);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const seenAdd = useRef<number | null>(null);

  useEffect(() => {
    const onOpen = () => {
      returnTo.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener(OPEN_CART, onOpen);
    return () => window.removeEventListener(OPEN_CART, onOpen);
  }, []);

  // Ouvrir après un ajout (pas au chargement).
  useEffect(() => {
    if (!lastAdded || lastAdded.at === seenAdd.current) return;
    seenAdd.current = lastAdded.at;
    returnTo.current = document.activeElement as HTMLElement | null;
    setOpen(true);
  }, [lastAdded]);

  // La page panier remplace le panneau ; une navigation le ferme.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    document.documentElement.classList.add('cap-locked');
    const t = window.setTimeout(() => closeRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if (e.key !== 'Tab' || !panelRef.current) return;
      // Garder le focus dans le panneau
      const items = [...panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, select')];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.documentElement.classList.remove('cap-locked');
      window.removeEventListener('keydown', onKey);
      returnTo.current?.focus?.();
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className={`cap-drawer${open ? ' is-open' : ''}`} inert={!open}>
      <div className="cap-drawer__veil" onClick={close} aria-hidden="true" />
      <div ref={panelRef} className="cap-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="cap-drawer-title">
        <div className="cap-drawer__head">
          <h2 id="cap-drawer-title" className="cap-drawer__title">
            Panier{flow.ready && count > 0 && <span className="cap-drawer__count">{count}</span>}
          </h2>
          <button ref={closeRef} type="button" className="cap-drawer__close" onClick={close}>
            <span className="cap-sr">Fermer le panier</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.1"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </div>

        {flow.empty || !flow.ready ? (
          <div className="cap-drawer__empty">
            <p className="cap-drawer__empty-text">{flow.ready ? 'Votre panier est vide.' : 'Chargement du panier…'}</p>
            {flow.ready && <Link href="/shop" className="cap-arrow" onClick={close}><span>Voir la boutique</span><svg aria-hidden="true" viewBox="0 0 24 10" width="24" height="10"><path d="M0 5h22M18 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg></Link>}
          </div>
        ) : (
          <>
            <div className="cap-drawer__body">
              <CartLines flow={flow} compact onNavigate={close} />
            </div>
            <div className="cap-drawer__foot">
              <CartSummary flow={flow} idPrefix="drawer">
                <Link href="/panier" className="cap-drawer__full" onClick={close}>Voir le panier en détail</Link>
              </CartSummary>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
