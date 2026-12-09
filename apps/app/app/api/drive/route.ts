import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { requireUser } from '@/server/session';
import { driveConfigured, getLink, openToken } from '@/server/drive';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const link = driveConfigured() ? await getLink(u.id) : undefined;
  return NextResponse.json({ configured: driveConfigured(), connected: !!link, email: link?.googleEmail ?? null });
}

/** Déconnexion : révoque l'accès chez Google et efface le jeton. Les fichiers restent dans le Drive de l'utilisatrice. */
export async function DELETE(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const link = await getLink(u.id);
  if (link) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(openToken(link.refreshTokenEnc))}`, { method: 'POST' }).catch(() => {});
    await createDb(process.env.DATABASE_URL!).delete(schema.driveLink).where(eq(schema.driveLink.userId, u.id));
  }
  return NextResponse.json({ ok: true });
}
