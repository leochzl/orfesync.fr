import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { requireUser } from '@/server/session';
import { publicOrigin } from '@/server/public-origin';
import { DRIVE_SCOPES, driveConfigured, redirectUri } from '@/server/drive';

export const dynamic = 'force-dynamic';

/** Démarre la connexion Google (redirection — fonctionne aussi dans l'app installée sur iPhone/iPad). */
export async function GET(req: NextRequest) {
  const base = publicOrigin(req);
  const u = await requireUser(req);
  if (!u) return NextResponse.redirect(new URL('/login', base));
  const retour = req.nextUrl.searchParams.get('retour');
  // « bienvenue » : connexion lancée depuis la configuration guidée, on y revient (docs/4_UI_UX.md §5.1).
  const back = retour === 'ouvrir' || retour === 'bienvenue' ? retour : 'sauvegarde';
  if (!driveConfigured()) return NextResponse.redirect(new URL(back === 'bienvenue' ? '/bienvenue?drive=non-configure' : '/reglages?onglet=stockage&drive=non-configure', base));
  const state = randomBytes(24).toString('base64url');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(base), response_type: 'code', scope: DRIVE_SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state, login_hint: u.email,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set('ofs-drive-state', `${state}.${back}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/drive', maxAge: 600 });
  return res;
}
