/**
 * Ce dont chaque page a besoin : le site résolu, son thème, la vue du catalogue, et les métadonnées (title,
 * description, Open Graph, noindex en aperçu).
 */
import 'server-only';
import { cache } from 'react';
import type { Metadata } from 'next';
import type { SiteImage } from '@orfesync/site-kit';
import { getTheme } from '@/themes';
import { loadAvailability, requireSite, resolveRequest, type RequestSite } from './site';
import { buildSiteView, CatalogView, type SiteView } from './views';
import type { Theme } from './theme';

export type HostParams = Promise<{ host: string }>;

export interface PageContext {
  ctx: RequestSite;
  theme: Theme;
  site: SiteView;
  catalog: CatalogView;
}

const build = cache(async (ctx: RequestSite): Promise<PageContext> => {
  const avail = await loadAvailability(ctx.site);
  const s = ctx.site;
  return {
    ctx,
    theme: getTheme(s.theme),
    site: buildSiteView({ slug: s.slug, origin: ctx.origin, content: s.content, catalog: s.catalog, settings: s.settings, status: s.status, preview: ctx.preview, canSell: ctx.canSell }),
    catalog: new CatalogView(s.catalog, avail),
  };
});

/** Pour une page : 404 / redirection gérées, puis contexte complet. */
export async function pageContext(params: HostParams): Promise<PageContext> {
  const { host } = await params;
  return build(await requireSite(host));
}

/** Pour la mise en page et not-found : contexte si le site existe (pas de 404 ni de redirection levés ici). */
export async function maybePageContext(host: string): Promise<PageContext | null> {
  const r = await resolveRequest(host);
  return r.kind === 'site' ? build(r.ctx) : null;
}

const abs = (origin: string, url: string) => (url.startsWith('/') ? `${origin}${url}` : url);

/** Métadonnées d'une page. `title` absent : titre du site. */
export async function pageMetadata(params: HostParams, page: { title?: string; description?: string; image?: SiteImage; path: string; noindex?: boolean; type?: 'website' | 'article' }): Promise<Metadata> {
  const { host } = await params;
  const r = await resolveRequest(host);
  if (r.kind !== 'site') return { robots: { index: false } };
  const { ctx } = r;
  const c = ctx.site.content;
  const siteTitle = c.seo.title ?? c.brand.name;
  const description = page.description || c.seo.description || c.brand.tagline || undefined;
  const image = page.image ?? c.seo.image ?? c.home.hero.images[0];
  const noindex = page.noindex || ctx.preview || ctx.gate !== 'open';
  const title = page.title ? `${page.title} — ${c.brand.name}` : siteTitle;
  return {
    metadataBase: new URL(ctx.origin),
    title: { absolute: title },
    ...(description ? { description } : {}),
    alternates: { canonical: page.path },
    openGraph: {
      type: page.type ?? 'website',
      locale: 'fr_FR',
      siteName: c.brand.name,
      title,
      ...(description ? { description } : {}),
      url: page.path,
      ...(image ? { images: [{ url: abs(ctx.origin, image.url), ...(image.w && image.h ? { width: image.w, height: image.h } : {}), ...(image.alt ? { alt: image.alt } : {}) }] } : {}),
    },
    twitter: { card: image ? 'summary_large_image' : 'summary' },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
  };
}
