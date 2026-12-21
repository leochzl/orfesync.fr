import { resolveRequest } from '@/core/site';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ host: string }> }) {
  const r = await resolveRequest((await params).host);
  if (r.kind === 'redirect') return Response.redirect(r.url, 301);
  // Indexable seulement en ligne (brouillon, pause, aperçu : rien).
  const open = r.kind === 'site' && r.ctx.site.status === 'live';
  const body = open
    ? `User-agent: *\nAllow: /\nDisallow: /panier\nDisallow: /commande/\nDisallow: /api/\n\nSitemap: ${r.ctx.origin}/sitemap.xml\n`
    : 'User-agent: *\nDisallow: /\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
