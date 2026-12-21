/**
 * Résolution du site servi : nom d'hôte → site, statut, aperçu privé, redirection vers le domaine principal.
 * Une seule lecture en base par requête (React `cache`), partagée par la mise en page, la page et les métadonnées.
 */
import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { notFound, permanentRedirect } from 'next/navigation';
import { createDb, type Db } from '@orfesync/db-server';
import { findSiteByHost, siteReservations, siteCatalog, siteContent, siteSettings, type SiteRow } from '@orfesync/db-server/site';
import { availability, matchHost, sanitizeCatalog, sanitizeContent, sanitizeSettings, type SiteCatalog, type SiteContent, type SiteSettings, type SiteStatus } from '@orfesync/site-kit';
import { normalizeHost, originFor, PREVIEW_COOKIE } from './host';
import { FIXTURE_PREVIEW_TOKEN, fixtureCatalog, fixtureContent, fixtureSettings } from './fixtures';

export const rootDomain = () => process.env.SITES_ROOT_DOMAIN ?? 'orfesync.fr';
export const fixtureMode = () => process.env.SITES_FIXTURE === '1' && process.env.NODE_ENV !== 'production';

export const getDb = cache((): Db => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL manquante');
  return createDb(process.env.DATABASE_URL);
});

export interface LoadedSite {
  id: string;
  userId: string;
  slug: string;
  theme: string;
  status: SiteStatus;
  primaryHost: string | null;
  previewToken: string;
  content: SiteContent;
  catalog: SiteCatalog;
  settings: SiteSettings;
  stripeAccountId: string | null;
  stripeChargesEnabled: boolean;
  via: 'subdomain' | 'custom';
  /** Ligne en base (absente en mode fixture). */
  row: SiteRow | null;
}

const emptyCatalog = (): SiteCatalog => ({ version: 1, publishedAt: new Date(0).toISOString(), source: 'app', categories: [], collections: [], products: [] });
const asStatus = (s: string): SiteStatus => (s === 'live' || s === 'paused' ? s : 'draft');

function fixtureSite(host: string): LoadedSite | null {
  const m = matchHost(host, rootDomain());
  const slug = m.kind === 'subdomain' ? m.slug : 'atelier-des-lices';
  if (slug === 'inconnu' || m.kind === 'root') return null;
  return {
    id: 'fixture', userId: 'fixture', slug, theme: 'capobianco',
    status: slug === 'brouillon' ? 'draft' : slug === 'pause' ? 'paused' : 'live',
    primaryHost: slug === 'redirige' ? 'www.atelier-des-lices.example' : null,
    previewToken: FIXTURE_PREVIEW_TOKEN,
    content: fixtureContent, catalog: fixtureCatalog, settings: fixtureSettings,
    stripeAccountId: null, stripeChargesEnabled: false, via: m.kind === 'custom' ? 'custom' : 'subdomain', row: null,
  };
}

/** Site servi par ce nom d'hôte (sans port), ou null. */
export const loadSiteByHost = cache(async (host: string): Promise<LoadedSite | null> => {
  if (fixtureMode()) return fixtureSite(host);
  const found = await findSiteByHost(getDb(), host, rootDomain());
  if (!found) return null;
  const row = found.site;
  // Les documents sont contrôlés à l'écriture par l'app ; on les repasse au filtre pour ne jamais afficher un champ inattendu.
  const content = sanitizeContent(siteContent(row));
  const rawCatalog = siteCatalog(row);
  const catalog = rawCatalog ? { ...sanitizeCatalog(rawCatalog, rawCatalog.source), publishedAt: rawCatalog.publishedAt } : emptyCatalog();
  return {
    id: row.id, userId: row.userId, slug: row.slug, theme: row.theme, status: asStatus(row.status), primaryHost: row.primaryHost,
    previewToken: row.previewToken, content, catalog, settings: sanitizeSettings(siteSettings(row)),
    stripeAccountId: row.stripeAccountId, stripeChargesEnabled: row.stripeChargesEnabled, via: found.via, row,
  };
});

/** Disponibilité réelle (publiée − réservée) par déclinaison. */
export const loadAvailability = cache(async (site: LoadedSite): Promise<Map<string, number>> => {
  if (!site.row) return availability(site.catalog, []);
  return availability(site.catalog, await siteReservations(getDb(), site.row));
});

export interface RequestSite {
  site: LoadedSite;
  host: string;
  origin: string;
  /** Aperçu privé valide (cookie = jeton du site). */
  preview: boolean;
  /** Ce que voit la visiteuse : `soon` (pas encore en ligne), `paused`, ou le site. */
  gate: 'open' | 'soon' | 'paused';
  /** Paiement possible : site ouvert (ou aperçu) et compte Stripe actif. */
  canSell: boolean;
}

export type Resolution = { kind: 'none' } | { kind: 'redirect'; url: string } | { kind: 'site'; ctx: RequestSite };

export function previewValid(site: LoadedSite, cookie: string | undefined): boolean {
  if (!cookie || !site.previewToken || cookie.length !== site.previewToken.length) return false;
  let diff = 0;
  for (let i = 0; i < cookie.length; i++) diff |= cookie.charCodeAt(i) ^ site.previewToken.charCodeAt(i);
  return diff === 0;
}

export function buildRequestSite(site: LoadedSite, hostHeader: string, previewCookie: string | undefined): RequestSite {
  const preview = previewValid(site, previewCookie);
  const gate = preview || site.status === 'live' ? 'open' : site.status === 'paused' ? 'paused' : 'soon';
  return {
    site, host: normalizeHost(hostHeader) ?? '', origin: originFor(hostHeader), preview, gate,
    canSell: gate === 'open' && site.stripeChargesEnabled && !!site.stripeAccountId,
  };
}

/** Résolution complète pour une page (`hostParam` = premier segment réécrit par le middleware). */
export const resolveRequest = cache(async (hostParam: string): Promise<Resolution> => {
  const host = normalizeHost(decodeURIComponent(hostParam));
  if (!host) return { kind: 'none' };
  const site = await loadSiteByHost(host);
  if (!site) return { kind: 'none' };
  const h = await headers();
  const path = h.get('x-orfe-path') ?? '/';
  // Sous-domaine ou domaine secondaire alors qu'un domaine principal existe → domaine principal.
  if (site.primaryHost && host !== site.primaryHost) return { kind: 'redirect', url: `https://${site.primaryHost}${path.startsWith('/') ? path : '/'}` };
  const c = await cookies();
  return { kind: 'site', ctx: buildRequestSite(site, h.get('host') ?? host, c.get(PREVIEW_COOKIE)?.value) };
});

/** Pour les pages : 404 si aucun site, redirection permanente vers le domaine principal si besoin. */
export async function requireSite(hostParam: string): Promise<RequestSite> {
  const r = await resolveRequest(hostParam);
  if (r.kind === 'none') notFound();
  if (r.kind === 'redirect') permanentRedirect(r.url);
  return r.ctx;
}

/** Pour les routes API : site de l'en-tête Host (sans redirection). */
export async function siteFromRequest(req: Request): Promise<RequestSite | null> {
  const hostHeader = req.headers.get('host') ?? '';
  const host = normalizeHost(hostHeader);
  if (!host) return null;
  const site = await loadSiteByHost(host);
  if (!site) return null;
  const c = await cookies();
  return buildRequestSite(site, hostHeader, c.get(PREVIEW_COOKIE)?.value);
}
