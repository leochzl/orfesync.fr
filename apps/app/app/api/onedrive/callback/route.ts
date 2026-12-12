import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/server/session';
import { publicOrigin } from '@/server/public-origin';
import { accountEmail, exchangeOnedriveCode, saveOnedriveLink } from '@/server/onedrive';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const base = publicOrigin(req);
  const [state, back] = (req.cookies.get('ofs-onedrive-state')?.value ?? '').split('.');
  const dest = (q: string) => new URL(back === 'bienvenue' ? `/bienvenue?onedrive=${q}` : `/reglages?onglet=stockage&onedrive=${q}`, base);
  const u = await requireUser(req);
  if (!u) return NextResponse.redirect(new URL('/login', base));
  const p = req.nextUrl.searchParams;
  if (p.get('error')) return NextResponse.redirect(dest(p.get('error') === 'access_denied' ? 'refuse' : 'erreur'));
  if (!state || p.get('state') !== state || !p.get('code')) return NextResponse.redirect(dest('erreur'));
  try {
    const t = await exchangeOnedriveCode(p.get('code')!, base);
    if (!t.scope.toLowerCase().includes('files.readwrite.appfolder')) return NextResponse.redirect(dest('permission'));
    if (!t.refresh_token) return NextResponse.redirect(dest('erreur'));
    await saveOnedriveLink(u.id, t.refresh_token, accountEmail(t));
    const res = NextResponse.redirect(dest('ok'));
    res.cookies.delete({ name: 'ofs-onedrive-state', path: '/api/onedrive' });
    return res;
  } catch (e) {
    console.error('[onedrive callback]', (e as Error).message);
    return NextResponse.redirect(dest('erreur'));
  }
}
