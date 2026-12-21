'use client';
import { create } from 'zustand';
import { authClient } from './auth-client';
import { claimPendingReferral, pendingReferral } from './referral';

export interface Entitlement {
  status: 'trialing' | 'active' | 'past_due' | 'read_only' | 'suspended';
  plan: string | null;
  /** Offre : `app` ou `site` (site & boutique, docs/17_SITE_BOUTIQUE.md §2). Absent (ancien jeton) = `app`. */
  offer?: 'app' | 'site';
  trialEndsAt: string;
  validUntil: string;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
  hasSubscription?: boolean;
  token: string;
  user: { id?: string; name: string; email: string; role?: string };
}
type AccountStatus = 'unknown' | 'disabled' | 'anonymous' | 'authenticated';

const KEY = 'ofs-entitlement';

function b64urlDecode(s: string) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

/** Vérifie hors-ligne la signature Ed25519 du jeton d'accès. */
async function verifyToken(token: string): Promise<boolean> {
  try {
    const pub = process.env.NEXT_PUBLIC_ENTITLEMENT_PUBLIC_JWK;
    if (!pub) return false;
    const [h, b, s] = token.split('.') as [string, string, string];
    const key = await crypto.subtle.importKey('jwk', JSON.parse(atob(pub)) as JsonWebKey, { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, b64urlDecode(s), new TextEncoder().encode(`${h}.${b}`));
  } catch {
    return false;
  }
}

function tokenClaims(token: string): Record<string, unknown> | null {
  try { return JSON.parse(new TextDecoder().decode(b64urlDecode(token.split('.')[1] ?? ''))) as Record<string, unknown>; } catch { return null; }
}

interface Account {
  status: AccountStatus;
  entitlement: Entitlement | null;
  offline: boolean;
  check: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAccount = create<Account>((set) => ({
  status: 'unknown',
  entitlement: null,
  offline: false,
  check: async () => {
    const cached = (() => {
      try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Entitlement | null; } catch { return null; }
    })();
    try {
      const r = await fetch('/api/entitlement', { cache: 'no-store', credentials: 'include' });
      if (r.status === 503) return set({ status: 'disabled' }); // auth non configurée (dev)
      if (r.status === 401) { localStorage.removeItem(KEY); return set({ status: 'anonymous', entitlement: null }); }
      if (!r.ok) throw new Error(String(r.status));
      const e = (await r.json()) as Entitlement;
      localStorage.setItem(KEY, JSON.stringify(e));
      set({ status: 'authenticated', entitlement: e, offline: false });
      // Parrainage resté en attente (réseau coupé à l'inscription) : nouvel essai, l'essai prolongé arrive au prochain contrôle.
      if (pendingReferral()) void claimPendingReferral();
    } catch {
      // hors-ligne : on se fie au dernier jeton signé, s'il est authentique et non expiré
      // (seul le contenu SIGNÉ du jeton fait foi : une copie locale modifiée ne rouvre pas l'accès)
      if (!cached) return set({ status: 'anonymous', entitlement: null, offline: true });
      const claims = (await verifyToken(cached.token)) ? tokenClaims(cached.token) : null;
      const valid = !!claims && new Date(String(claims.validUntil)) > new Date();
      const entitlement: Entitlement = claims
        ? { ...cached, status: valid ? (claims.status as Entitlement['status']) : 'read_only', trialEndsAt: String(claims.trialEndsAt), validUntil: String(claims.validUntil) }
        : { ...cached, status: 'read_only' };
      set({ status: 'authenticated', entitlement, offline: true });
    }
  },
  signOut: async () => {
    await authClient.signOut().catch(() => {});
    localStorage.removeItem(KEY);
    set({ status: 'anonymous', entitlement: null });
  },
}));

export const isReadOnly = (e: Entitlement | null) => !!e && (e.status === 'read_only' || e.status === 'suspended');
export const trialDaysLeft = (e: Entitlement | null) => (e?.status === 'trialing' ? Math.max(0, Math.ceil((new Date(e.trialEndsAt).getTime() - Date.now()) / 864e5)) : null);
