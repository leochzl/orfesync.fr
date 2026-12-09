import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/server/session';
import { openToken } from '@/server/token-seal';
import { deleteOnedriveLink, getOnedriveLink, onedriveConfigured, refreshOnedrive, saveOnedriveLink } from '@/server/onedrive';

export const dynamic = 'force-dynamic';

/** Accès temporaire (≈ 1 h) au OneDrive pour le navigateur. Le serveur ne lit ni n'écrit aucun fichier. */
export async function POST(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!onedriveConfigured()) return NextResponse.json({ error: 'not-configured' }, { status: 503 });
  const link = await getOnedriveLink(u.id);
  if (!link) return NextResponse.json({ error: 'not-connected' }, { status: 404 });
  try {
    const t = await refreshOnedrive(openToken(link.refreshTokenEnc));
    // Microsoft fait tourner le jeton de renouvellement : on garde le plus récent
    if (t.refresh_token) await saveOnedriveLink(u.id, t.refresh_token);
    return NextResponse.json({ accessToken: t.access_token, expiresAt: Date.now() + (t.expires_in - 120) * 1000, email: link.accountEmail }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    // accès retiré côté Microsoft, ou jeton expiré (90 j sans utilisation) → déconnexion propre
    if ((e as { oauthError?: string }).oauthError === 'invalid_grant') {
      await deleteOnedriveLink(u.id);
      return NextResponse.json({ error: 'revoked' }, { status: 410 });
    }
    console.error('[onedrive token]', (e as Error).message);
    return NextResponse.json({ error: 'microsoft-unavailable' }, { status: 502 });
  }
}
