'use client';
/**
 * Panier côté navigateur (localStorage, une clé par site) et accès aux routes du cœur (`/api/cart`, `/api/checkout`,
 * `/api/contact`). Les thèmes utilisent ces crochets pour l'interaction ; aucun prix n'est calculé ici.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CartLine, CartTotals, ShippingMethod } from '@orfesync/site-kit';

const MAX_QTY = 20;

interface CartState {
  ready: boolean;
  lines: CartLine[];
  count: number;
  add: (variantId: string, qty?: number, max?: number) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  /** Dernier ajout (pour un message « Ajouté au panier »). */
  lastAdded: { variantId: string; at: number } | null;
}

const CartContext = createContext<CartState | null>(null);

function read(key: string): CartLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((l): l is CartLine => !!l && typeof l.variantId === 'string' && Number.isInteger(l.qty) && l.qty > 0).slice(0, 30);
  } catch {
    return [];
  }
}

export function CartProvider({ storageKey, children }: { storageKey: string; children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const [lastAdded, setLastAdded] = useState<CartState['lastAdded']>(null);

  useEffect(() => {
    setLines(read(storageKey));
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) setLines(read(storageKey));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [storageKey]);

  const update = useCallback((fn: (prev: CartLine[]) => CartLine[]) => {
    setLines((prev) => {
      const next = fn(prev).filter((l) => l.qty > 0);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // stockage plein ou interdit (navigation privée) : le panier reste en mémoire
      }
      return next;
    });
  }, [storageKey]);

  const value = useMemo<CartState>(() => ({
    ready,
    lines,
    count: lines.reduce((s, l) => s + l.qty, 0),
    lastAdded,
    add: (variantId, qty = 1, max = MAX_QTY) => {
      update((prev) => {
        const cur = prev.find((l) => l.variantId === variantId)?.qty ?? 0;
        const q = Math.max(0, Math.min(max, MAX_QTY, cur + qty));
        return cur ? prev.map((l) => (l.variantId === variantId ? { ...l, qty: q } : l)) : [...prev, { variantId, qty: q }];
      });
      setLastAdded({ variantId, at: Date.now() });
    },
    setQty: (variantId, qty) => update((prev) => prev.map((l) => (l.variantId === variantId ? { ...l, qty: Math.max(0, Math.min(MAX_QTY, Math.floor(qty))) } : l))),
    remove: (variantId) => update((prev) => prev.filter((l) => l.variantId !== variantId)),
    clear: () => update(() => []),
  }), [ready, lines, lastAdded, update]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const c = useContext(CartContext);
  if (!c) throw new Error('useCart hors de CartProvider');
  return c;
}

/** Vide le panier une fois (page de remerciement). */
export function ClearCart() {
  const { ready, clear, count } = useCart();
  const done = useRef(false);
  useEffect(() => {
    if (ready && !done.current) {
      done.current = true;
      if (count) clear();
    }
  }, [ready, clear, count]);
  return null;
}

// ---------------------------------------------------------------- Devis du panier (serveur)
export type ShippingOption = ShippingMethod & { finalCents: number };

export interface CartQuote {
  totals: CartTotals;
  options: ShippingOption[];
  avail: Record<string, number>;
  links: Record<string, string>;
  messages: string[];
}

/** Recalcule le panier côté serveur à chaque changement (lignes, mode de livraison, pays). */
export function useCartQuote(opts: { methodId?: string; country?: string }) {
  const { lines, ready } = useCart();
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify([lines, opts.methodId ?? null, opts.country ?? null]);

  useEffect(() => {
    if (!ready) return;
    if (!lines.length) {
      setQuote(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        await releaseAbandonedCheckout(); // retour depuis Stripe : sa propre réservation ne doit pas compter
        if (ctrl.signal.aborted) return;
        const r = await fetch('/api/cart', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines, methodId: opts.methodId, country: opts.country }), signal: ctrl.signal });
        if (!r.ok) throw new Error(String(r.status));
        setQuote((await r.json()) as CartQuote);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError('Impossible de mettre à jour le panier. Vérifiez votre connexion.');
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  return { quote, loading, error, empty: ready && !lines.length, ready };
}

/** Retour depuis Stripe sans payer (`/panier?annule={id}`) : réservation levée avant tout nouveau passage au paiement. */
let cancelling: Promise<unknown> | null = null;
function releaseAbandonedCheckout(): Promise<unknown> {
  if (cancelling) return cancelling;
  const url = new URL(window.location.href);
  const orderId = url.searchParams.get('annule');
  if (!orderId) return Promise.resolve();
  url.searchParams.delete('annule');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  cancelling = fetch('/api/checkout/cancel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId }), keepalive: true })
    .catch(() => { /* la réservation expirera d'elle-même */ })
    .finally(() => (cancelling = null));
  return cancelling;
}

/** Passage au paiement (Stripe Checkout, compte de l'atelier). */
export function useCheckout() {
  const { lines } = useCart();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void releaseAbandonedCheckout();
  }, []);
  const submit = useCallback(async (input: { methodId: string; country?: string; email?: string }) => {
    setPending(true);
    setError(null);
    try {
      await releaseAbandonedCheckout();
      const r = await fetch('/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines, ...input }) });
      const data = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (r.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(data.error ?? 'Le paiement n’a pas pu démarrer. Réessayez dans un instant.');
    } catch {
      setError('Le paiement n’a pas pu démarrer. Vérifiez votre connexion.');
    }
    setPending(false);
  }, [lines]);
  return { submit, pending, error };
}

// ---------------------------------------------------------------- Formulaire de contact
export function useContactForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const submit = useCallback(async (form: HTMLFormElement) => {
    const fd = new FormData(form);
    setState('sending');
    setError(null);
    try {
      const r = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: fd.get('name'), email: fd.get('email'), message: fd.get('message'), website: fd.get('website'), product: fd.get('product'), variant: fd.get('variant') }),
      });
      const data = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (r.ok && data.ok) {
        setState('sent');
        form.reset();
        return;
      }
      setError(data.error ?? 'Le message n’a pas pu partir. Réessayez plus tard.');
    } catch {
      setError('Le message n’a pas pu partir. Vérifiez votre connexion.');
    }
    setState('error');
  }, []);
  return { state, error, submit };
}
