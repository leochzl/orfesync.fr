import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { requireUser } from '@/server/session';
import { publicOrigin } from '@/server/public-origin';
import { ONEDRIVE_SCOPES, authorizeUrl, onedriveConfigured, onedriveRedirectUri } from '@/server/onedrive';

export const dynamic = 'force-dynamic';

/** Démarre la connexion Microsoft (redirection — fonctionne aussi dans l'app installée sur iPhone/iPad). */
export async function GET(req: NextRequest) {
  const base = publicOrigin(req);
  const u = await requireUser(req);
  if (!u) return NextResponse.redirect(new URL('/login', base));
  const retour = req.nextUrl.searchParams.get('retour');
  // « bienvenue » : connexion lancée depuis la configuration guidée, on y revient (docs/4_UI_UX.md §5.1).
  const back = retour === 'ouvrir' || retour === 'bienvenue' ? retour : 'sauvegarde';
  if (!onedriveConfigured()) return NextResponse.redirect(new URL(back === 'bienvenue' ? '/bienvenue?onedrive=non-configure' : '/reglages?onglet=stockage&onedrive=non-configure', base));
  const state = randomBytes(24).toString('base64url');
  const url = new URL(authorizeUrl());
  url.search = new URLSearchParams({
    client_id: process.env.MICROSOFT_CLIENT_ID!, redirect_uri: onedriveRedirectUri(base), response_type: 'code', response_mode: 'query',
    scope: ONEDRIVE_SCOPES.join(' '), state, prompt: 'select_account',
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set('ofs-onedrive-state', `${state}.${back}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/onedrive', maxAge: 600 });
  return res;
}
