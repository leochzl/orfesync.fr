import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { requireUser } from '@/server/session';
import { nextcloudTarget } from '@/server/nextcloud-target';

export const dynamic = 'force-dynamic';

/**
 * Repère Nextcloud lié au compte : adresse du serveur + identifiant, SANS mot de passe (il reste sur l'appareil).
 * Permet, sur un nouvel appareil, de dire « votre sauvegarde est sur cloud.exemple.fr : reconnectez-vous ».
 * Toute erreur (table absente, base injoignable) renvoie « aucun repère » : la détection n'est qu'un confort.
 */
const db = () => createDb(process.env.DATABASE_URL!);
const dev = process.env.NODE_ENV !== 'production';

export async function GET(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const [row] = await db().select({ server: schema.nextcloudLink.server, loginName: schema.nextcloudLink.loginName }).from(schema.nextcloudLink).where(eq(schema.nextcloudLink.userId, u.id));
    return NextResponse.json({ link: row ?? null }, { headers: { 'cache-control': 'no-store' } });
  } catch {
    return NextResponse.json({ link: null }, { headers: { 'cache-control': 'no-store' } });
  }
}

export async function PUT(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { server?: unknown; loginName?: unknown } | null;
  const server = typeof body?.server === 'string' ? body.server : '';
  const loginName = typeof body?.loginName === 'string' ? body.loginName.trim() : '';
  // même validation que le relais : on ne mémorise qu'une adresse que le relais accepterait de joindre
  const ok = server.length <= 300 && loginName.length > 0 && loginName.length <= 200 && !!nextcloudTarget(`${server}/remote.php/dav/files/x`, dev);
  if (!ok) return NextResponse.json({ error: 'bad-request' }, { status: 400 });
  try {
    const values = { server, loginName, updatedAt: new Date() };
    await db().insert(schema.nextcloudLink).values({ userId: u.id, ...values }).onConflictDoUpdate({ target: schema.nextcloudLink.userId, set: values });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}

export async function DELETE(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try { await db().delete(schema.nextcloudLink).where(eq(schema.nextcloudLink.userId, u.id)); } catch { /* rien à effacer */ }
  return NextResponse.json({ ok: true });
}
