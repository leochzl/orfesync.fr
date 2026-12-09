'use client';
import { create } from 'zustand';
import type { SupportKind } from '@orfesync/db-server/support';

/** Support in-app (docs/16_AIDE_SUPPORT.md §4) : mes demandes, suivies depuis Aide & contact. Aucune donnée de l'atelier. */

export interface SupportMessage { id: string; author: 'user' | 'admin'; body: string; createdAt: string }
export interface SupportTicket {
  id: string; number: number; kind: SupportKind; subject: string;
  status: 'new' | 'open' | 'answered' | 'resolved'; unread: boolean;
  createdAt: string; updatedAt: string; messages: SupportMessage[];
}

interface Support {
  loaded: boolean;
  error?: string;
  tickets: SupportTicket[];
  load: () => Promise<void>;
  create: (input: { kind: SupportKind; subject: string; body: string; context?: Record<string, unknown> }) => Promise<{ ok: true; number: number; id: string } | { ok: false; error: string }>;
  reply: (id: string, body: string) => Promise<{ ok: boolean; error?: string }>;
  markRead: (id: string) => Promise<void>;
  resolve: (id: string) => Promise<void>;
}

const json = (r: Response) => r.json().catch(() => ({})) as Promise<Record<string, unknown>>;
const OFFLINE = 'Pas de connexion internet : votre demande n’a pas pu partir. Réessayez quand vous serez connecté·e, ou écrivez à contact@orfesync.fr.';

let loadSeq = 0;

export const useSupport = create<Support>((set, get) => ({
  loaded: false,
  tickets: [],
  load: async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    // Seule la réponse du DERNIER chargement s'applique : un chargement lancé avant une action (résoudre, répondre)
    // ne doit pas effacer son résultat en arrivant après elle.
    const seq = ++loadSeq;
    try {
      const r = await fetch('/api/support', { cache: 'no-store', credentials: 'include' });
      if (seq !== loadSeq) return;
      if (!r.ok) return set({ loaded: true, error: r.status === 401 ? undefined : 'Impossible de charger vos demandes.' });
      const j = (await r.json()) as { tickets: SupportTicket[] };
      if (seq !== loadSeq) return;
      set({ loaded: true, tickets: j.tickets, error: undefined });
    } catch {
      set({ loaded: true });
    }
  },
  create: async (input) => {
    if (!navigator.onLine) return { ok: false, error: OFFLINE };
    try {
      const r = await fetch('/api/support', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
      const j = await json(r);
      if (!r.ok) return { ok: false, error: (j.error as string) ?? 'Envoi impossible pour le moment. Réessayez dans un instant.' };
      void get().load();
      return { ok: true, number: j.number as number, id: j.id as string };
    } catch {
      return { ok: false, error: OFFLINE };
    }
  },
  reply: async (id, body) => {
    if (!navigator.onLine) return { ok: false, error: OFFLINE };
    try {
      const r = await fetch(`/api/support/${id}`, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body }) });
      const j = await json(r);
      if (!r.ok) return { ok: false, error: (j.error as string) ?? 'Envoi impossible.' };
      await get().load();
      return { ok: true };
    } catch {
      return { ok: false, error: OFFLINE };
    }
  },
  markRead: async (id) => {
    if (!get().tickets.find((t) => t.id === id)?.unread) return;
    loadSeq++;
    set({ tickets: get().tickets.map((t) => (t.id === id ? { ...t, unread: false } : t)) });
    await fetch(`/api/support/${id}`, { method: 'PATCH', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ read: true }) }).catch(() => {});
  },
  resolve: async (id) => {
    loadSeq++; // un chargement en cours ne doit pas ré-afficher l'ancien statut
    set({ tickets: get().tickets.map((t) => (t.id === id ? { ...t, status: 'resolved', unread: false } : t)) });
    await fetch(`/api/support/${id}`, { method: 'PATCH', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resolved: true }) }).catch(() => {});
    await get().load();
  },
}));

/** Ouverture du formulaire de contact depuis n'importe où (bouton « ? », centre d'aide, palette ⌘K). */
export const useContact = create<{ open: boolean; kind?: SupportKind; show: (kind?: SupportKind) => void; hide: () => void }>((set) => ({
  open: false,
  show: (kind) => set({ open: true, kind }),
  hide: () => set({ open: false }),
}));

/** Nouveautés vues sur cet appareil (simple confort : pastille sur le bouton « ? »). */
const SEEN_KEY = 'ofs-changelog-seen';
export const changelogSeen = () => { try { return localStorage.getItem(SEEN_KEY) ?? ''; } catch { return ''; } };
export const markChangelogSeen = (date: string) => { try { localStorage.setItem(SEEN_KEY, date); } catch {} };
