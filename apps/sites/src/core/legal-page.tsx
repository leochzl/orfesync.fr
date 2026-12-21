/** Pages légales générées (textes types de site-kit), mises en page par le thème. */
import 'server-only';
import { notFound } from 'next/navigation';
import { LEGAL_DISCLAIMER, legalPages, type LegalPage } from '@orfesync/site-kit';
import { maybePageContext, pageContext, pageMetadata, type HostParams } from './page';

export async function legalMetadata(params: HostParams, slug: LegalPage['slug']) {
  const pc = await maybePageContext((await params).host);
  const page = pc ? legalPages(pc.ctx.site.settings, pc.site.name).find((p) => p.slug === slug) : undefined;
  return pageMetadata(params, { title: page?.title ?? 'Informations', path: `/${slug}` });
}

export async function LegalRoute({ params, slug }: { params: HostParams; slug: LegalPage['slug'] }) {
  const { theme, site, ctx } = await pageContext(params);
  const page = legalPages(ctx.site.settings, site.name).find((p) => p.slug === slug);
  if (!page) notFound();
  // L'avertissement « texte type » ne s'adresse qu'à l'atelier : visible en aperçu seulement.
  return <theme.Legal site={site} page={page} {...(ctx.preview ? { disclaimer: LEGAL_DISCLAIMER } : {})} />;
}
