'use client';
/**
 * Client des routes « Mon site » (docs/17_SITE_BOUTIQUE.md §12). Le serveur ne garde que ce que l'atelier publie ;
 * l'app reste la source de vérité (stock, ventes, clientes).
 */
import type { GoLiveBlocker, SiteCatalog, SiteContent, SiteOrder, SiteSettings, SiteStatus } from '@orfesync/site-kit';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';

export interface SiteDomain {
  hostname: string;
  status: 'pending_dns' | 'pending_ssl' | 'active' | 'error' | string;
  /** Enregistrements DNS à poser (forme libre côté serveur : lue avec `domainRecords`). */
  records: unknown;
  error: string | null;
}

export interface MySite {
  id: string;
  slug: string;
  theme: string;
  status: SiteStatus;
  primaryHost: string | null;
  urls: { subdomain: string; primary: string; preview: string };
  content: SiteContent;
  settings: SiteSettings;
  catalog: { publishedAt: string; source: 'app' | 'import' | string; products: number } | null;
  contentPublishedAt: string | null;
  liveAt: string | null;
  stripe: { connected: boolean; chargesEnabled: boolean; detailsSubmitted: boolean };
  domains: SiteDomain[];
  blockers: GoLiveBlocker[];
}

export class SiteApiError extends Error {
  constructor(public status: number, msg: string, public body: Record<string, unknown> = {}) {
    super(msg);
  }
}

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  if (isDemo()) throw new SiteApiError(0, DEMO_BLOCKED);
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw new SiteApiError(0, 'Hors ligne : réessayez une fois connectée à internet.');
  let r: Response;
  try {
    r = await fetch(url, { ...init, cache: 'no-store', credentials: 'include', headers: { 'content-type': 'application/json', ...(init.headers ?? {}) } });
  } catch {
    throw new SiteApiError(0, 'Pas de connexion au serveur : réessayez dans un instant.');
  }
  const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (r.ok) return body as T;
  if (r.status === 401) throw new SiteApiError(401, 'Reconnectez-vous pour continuer.', body);
  if (r.status === 403 && body.error === 'offer') throw new SiteApiError(403, 'Cette action demande l’offre Site & boutique.', body);
  if (r.status === 503) throw new SiteApiError(503, typeof body.error === 'string' ? body.error : 'Service indisponible sur ce serveur.', body);
  throw new SiteApiError(r.status, typeof body.error === 'string' ? body.error : `Erreur ${r.status}`, body);
}

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export type SlugAnswer = { ok: true } | { ok: false; reason: string; message: string };
export interface StripeState { connected: boolean; chargesEnabled: boolean; detailsSubmitted: boolean }

export const siteApi = {
  get: () => call<{ offer: 'app' | 'site'; site: MySite | null }>('/api/site'),
  create: (slug: string, name: string) => call<{ site: MySite }>('/api/site', { method: 'POST', ...json({ slug, name }) }),
  patch: (patch: { content?: SiteContent; settings?: SiteSettings; theme?: string }) => call<{ site: MySite }>('/api/site', { method: 'PATCH', ...json(patch) }),
  checkSlug: (s: string, signal?: AbortSignal) => call<SlugAnswer>(`/api/site/slug?${new URLSearchParams({ s })}`, { signal }),
  publishCatalog: (catalog: SiteCatalog) => call<{ ok: boolean; products: number; publishedAt: string }>('/api/site/catalog', { method: 'POST', ...json({ catalog }) }),
  importSite: (url: string) => call<{ content: SiteContent; catalogUrl?: string }>('/api/site/import', { method: 'POST', ...json({ url }) }),
  stripeConnect: () => call<{ url: string }>('/api/site/stripe/connect', { method: 'POST', ...json({}) }),
  stripeStatus: () => call<StripeState>('/api/site/stripe/status'),
  addDomain: (hostname: string) => call<{ domain: SiteDomain }>('/api/site/domains', { method: 'POST', ...json({ hostname }) }),
  checkDomain: (hostname: string) => call<{ domain: SiteDomain }>('/api/site/domains/check', { method: 'POST', ...json({ hostname }) }),
  removeDomain: (hostname: string) => call<{ ok: boolean }>(`/api/site/domains?${new URLSearchParams({ hostname })}`, { method: 'DELETE' }),
  setPrimary: (hostname: string | null) => call<{ site: MySite }>('/api/site/domains/primary', { method: 'POST', ...json({ hostname }) }),
  setStatus: (status: SiteStatus) => call<{ site: MySite }>('/api/site/status', { method: 'POST', ...json({ status }) }),
  orders: (pending = false) => call<{ orders: SiteOrder[] }>(`/api/site/orders${pending ? '?pending=1' : ''}`),
  consume: (ids: string[]) => call<{ ok: boolean }>('/api/site/orders/consume', { method: 'POST', ...json({ ids }) }),
  ship: (id: string, carrier?: string, tracking?: string) => call<{ order: SiteOrder }>('/api/site/orders/ship', { method: 'POST', ...json({ id, ...(carrier ? { carrier } : {}), ...(tracking ? { tracking } : {}) }) }),
};

/** Enregistrements DNS d'un domaine, quelle que soit leur forme côté serveur ; à défaut, le CNAME attendu. */
export function domainRecords(d: SiteDomain, target = 'domains.orfesync.fr'): { type: string; name: string; value: string }[] {
  const list = Array.isArray(d.records) ? d.records : d.records && typeof d.records === 'object' ? [d.records] : [];
  const out = list.flatMap((r) => {
    if (!r || typeof r !== 'object') return [];
    const o = r as Record<string, unknown>;
    const value = String(o.value ?? o.target ?? o.content ?? o.data ?? '');
    if (!value) return [];
    return [{ type: String(o.type ?? 'CNAME').toUpperCase(), name: String(o.name ?? o.host ?? d.hostname), value }];
  });
  return out.length ? out : [{ type: 'CNAME', name: d.hostname, value: target }];
}
