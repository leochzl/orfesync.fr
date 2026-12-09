import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { requireUser } from '@/server/session';
import { driveConfigured, ensureFolder, getLink, openToken, refreshAccess } from '@/server/drive';

export const dynamic = 'force-dynamic';

/** Accès temporaire (≈ 1 h) au Drive pour le navigateur. Le serveur ne lit ni n'écrit aucun fichier. */
export async function POST(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!driveConfigured()) return NextResponse.json({ error: 'not-configured' }, { status: 503 });
  const link = await getLink(u.id);
  if (!link) return NextResponse.json({ error: 'not-connected' }, { status: 404 });
  try {
    const t = await refreshAccess(openToken(link.refreshTokenEnc));
    let folderId = link.folderId;
    if (!folderId) {
      folderId = await ensureFolder(t.access_token);
      await createDb(process.env.DATABASE_URL!).update(schema.driveLink).set({ folderId }).where(eq(schema.driveLink.userId, u.id));
    }
    return NextResponse.json({ accessToken: t.access_token, expiresAt: Date.now() + (t.expires_in - 120) * 1000, folderId, email: link.googleEmail }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    // jeton révoqué par l'utilisatrice côté Google → déconnexion propre
    if ((e as { status?: number }).status === 400) {
      await createDb(process.env.DATABASE_URL!).delete(schema.driveLink).where(eq(schema.driveLink.userId, u.id));
      return NextResponse.json({ error: 'revoked' }, { status: 410 });
    }
    return NextResponse.json({ error: 'google-unavailable' }, { status: 502 });
  }
}
