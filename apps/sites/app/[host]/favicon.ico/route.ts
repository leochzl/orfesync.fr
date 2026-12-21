import { resolveRequest } from '@/core/site';

export const dynamic = 'force-dynamic';

/** /favicon.ico : redirige vers l'icône de l'atelier (favicon, poinçon ou logo), sinon rien. */
export async function GET(req: Request, { params }: { params: Promise<{ host: string }> }) {
  const r = await resolveRequest((await params).host);
  const b = r.kind === 'site' ? r.ctx.site.content.brand : null;
  const icon = b?.favicon ?? b?.mark ?? b?.logo;
  if (!icon) return new Response(null, { status: 404 });
  return Response.redirect(new URL(icon.url, r.kind === 'site' ? r.ctx.origin : req.url).toString(), 302);
}
