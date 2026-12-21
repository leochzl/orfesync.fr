'use client';
/**
 * Activité du site (docs/17_SITE_BOUTIQUE.md §4.1) : commandes lues au serveur, une fois par ouverture d'écran,
 * partagées entre la vue d'ensemble de « Mon site », « Ma journée » et le badge du menu.
 */
import { create } from 'zustand';
import type { LocalStore } from '@orfesync/db-local';
import type { SiteOrder } from '@orfesync/site-kit';
import { siteApi } from '@/lib/site-api';
import { siteOrderSale } from '@/lib/domain/site-orders';

interface SiteActivityState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  orders: SiteOrder[];
  pending: SiteOrder[];
  loadedAt?: number;
  load: (opts?: { force?: boolean }) => Promise<void>;
}

/** Relecture au plus toutes les 60 s, sauf `force` (retour réseau, action sur une commande). */
export const useSiteActivity = create<SiteActivityState>((set, get) => ({
  status: 'idle',
  orders: [],
  pending: [],
  load: async ({ force } = {}) => {
    const s = get();
    if (s.status === 'loading') return;
    if (!force && s.loadedAt && Date.now() - s.loadedAt < 60_000) return;
    set({ status: s.loadedAt ? 'ready' : 'loading' });
    try {
      const [a, p] = await Promise.all([siteApi.orders(false), siteApi.orders(true)]);
      set({ status: 'ready', orders: a.orders, pending: p.orders, loadedAt: Date.now() });
    } catch {
      set({ status: s.loadedAt ? 'ready' : 'error' });
    }
  },
}));

export interface SiteActivity {
  /** Payées, enregistrées comme ventes, pas encore expédiées. */
  toShip: SiteOrder[];
  /** Payées mais pas enregistrées : pièce vendue entre-temps. */
  toSettle: SiteOrder[];
  month: { count: number; totalCents: number };
  prevMonth: { count: number; totalCents: number };
  recent: SiteOrder[];
}

const PAID = new Set(['paid', 'shipped']);

/** Chiffres du site pour un mois donné (`YYYY-MM`) : commandes payées, hors annulées et remboursées. */
export function siteActivity(store: LocalStore, orders: SiteOrder[], pending: SiteOrder[], month: string): SiteActivity {
  const toSettle = pending.filter((o) => PAID.has(o.status) && !siteOrderSale(store, o)).sort((a, b) => a.number - b.number);
  const settle = new Set(toSettle.map((o) => o.id));
  const toShip = orders.filter((o) => o.status === 'paid' && !settle.has(o.id)).sort((a, b) => (a.paidAt ?? a.createdAt).localeCompare(b.paidAt ?? b.createdAt));
  const prev = (() => { const d = new Date(`${month}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();
  const sum = (m: string) => {
    const list = orders.filter((o) => PAID.has(o.status) && (o.paidAt ?? o.createdAt).slice(0, 7) === m);
    return { count: list.length, totalCents: list.reduce((n, o) => n + o.totalCents, 0) };
  };
  const recent = orders.filter((o) => PAID.has(o.status)).sort((a, b) => (b.paidAt ?? b.createdAt).localeCompare(a.paidAt ?? a.createdAt)).slice(0, 5);
  return { toShip, toSettle, month: sum(month), prevMonth: sum(prev), recent };
}
