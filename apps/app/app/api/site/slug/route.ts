import { NextResponse, type NextRequest } from 'next/server';
import { isSlugTaken } from '@orfesync/db-server/site';
import { checkSlug, SLUG_MESSAGES } from '@orfesync/site-kit';
import { siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/** Adresse libre ? Vérifiée contre la liste réservée et les sites existants (le sien compris comme libre). */
export async function GET(req: NextRequest) {
  const a = await siteAuth(req, false);
  if ('error' in a) return a.error;
  const c = checkSlug(req.nextUrl.searchParams.get('s') ?? '');
  if (!c.ok) return NextResponse.json({ ok: false, reason: c.reason, message: SLUG_MESSAGES[c.reason] });
  if (await isSlugTaken(a.db, c.slug, a.user.id)) return NextResponse.json({ ok: false, reason: 'taken', message: SLUG_MESSAGES.taken });
  return NextResponse.json({ ok: true, slug: c.slug });
}
