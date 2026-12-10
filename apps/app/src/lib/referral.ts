'use client';
/**
 * Parrainage côté app (docs/9_PROPAGATION.md §5) : le code arrive par `?ref=` (lien du site) ou par le cookie `ofs_ref`
 * posé par le site (même domaine parent en production). Gardé en localStorage jusqu'à la création du compte, puis
 * transmis à POST /api/referral/claim (idempotent ; le serveur refuse l'auto-parrainage).
 */
const KEY = 'ofs-ref';
const RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;

type Pending = { code: string; source?: string };

export function captureReferral(params: URLSearchParams): Pending | null {
  try {
    const q = params.get('ref')?.trim().toLowerCase();
    const cookie = document.cookie.match(/(?:^|; )ofs_ref=([a-z0-9-]+)/)?.[1];
    const code = q && RE.test(q) ? q : cookie && RE.test(cookie) ? cookie : null;
    const source = (params.get('utm_source') ?? document.cookie.match(/(?:^|; )ofs_ref_src=([\w-]+)/)?.[1] ?? '').slice(0, 40) || undefined;
    if (code) localStorage.setItem(KEY, JSON.stringify({ code, ...(source ? { source } : {}) }));
    return pendingReferral();
  } catch {
    return null;
  }
}

export function pendingReferral(): Pending | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pending | null;
    return v && RE.test(v.code) ? v : null;
  } catch {
    return null;
  }
}

/** Transmet le code au serveur une fois le compte créé (session active). Silencieux ; oublie le code s'il est refusé. */
export async function claimPendingReferral(): Promise<boolean> {
  const p = pendingReferral();
  if (!p) return false;
  try {
    const r = await fetch('/api/referral/claim', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) });
    if (r.ok || r.status === 400) localStorage.removeItem(KEY); // accepté, ou refusé définitivement (code inconnu, propre code…)
    return r.ok;
  } catch {
    return false; // réseau : on réessaiera
  }
}
