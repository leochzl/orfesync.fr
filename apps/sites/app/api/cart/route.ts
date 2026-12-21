/** POST /api/cart `{ lines, methodId?, country? }` → `{ totals, options, avail, links, messages }` (docs/17_SITE_BOUTIQUE.md §12). */
import { NextResponse } from 'next/server';
import { siteFromRequest } from '@/core/site';
import { parseCountry, parseLines, parseMethod, quoteCart } from '@/core/quote';

export async function POST(req: Request) {
  const ctx = await siteFromRequest(req);
  if (!ctx) return NextResponse.json({ error: 'Site introuvable.' }, { status: 404 });
  if (ctx.gate !== 'open') return NextResponse.json({ error: 'La boutique n’est pas ouverte.' }, { status: 409 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  const quote = await quoteCart(ctx.site, { lines: parseLines(body.lines), methodId: parseMethod(body.methodId), country: parseCountry(body.country, ctx.site) });
  return NextResponse.json(quote, { headers: { 'Cache-Control': 'no-store' } });
}
