import { resolveRequest } from '@/core/site';

export const dynamic = 'force-dynamic';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

export async function GET(_req: Request, { params }: { params: Promise<{ host: string }> }) {
  const r = await resolveRequest((await params).host);
  if (r.kind === 'redirect') return Response.redirect(r.url, 301);
  if (r.kind !== 'site' || r.ctx.site.status !== 'live') return new Response('Introuvable', { status: 404 });
  const { origin, site } = r.ctx;
  const archived = new Set(site.catalog.collections.filter((c) => c.archived).map((c) => c.slug));
  const lastmod = site.catalog.publishedAt.slice(0, 10);
  const urls = [
    '/', '/shop', '/a-propos', '/contact', '/livraison-retours', '/cgv', '/mentions-legales', '/confidentialite',
    ...(archived.size ? ['/archives'] : []),
    ...site.catalog.categories.filter((c) => site.catalog.products.some((p) => p.category === c.slug)).map((c) => `/shop/${c.slug}`),
    ...site.catalog.collections.filter((c) => !c.archived).map((c) => `/collections/${c.slug}`),
    ...site.catalog.products.map((p) => `/shop/p/${p.slug}`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(origin + u)}</loc><lastmod>${lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
