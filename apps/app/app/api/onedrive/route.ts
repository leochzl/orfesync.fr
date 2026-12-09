import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/server/session';
import { deleteOnedriveLink, getOnedriveLink, onedriveConfigured } from '@/server/onedrive';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const link = onedriveConfigured() ? await getOnedriveLink(u.id) : undefined;
  return NextResponse.json({ configured: onedriveConfigured(), connected: !!link, email: link?.accountEmail ?? null });
}

/** Déconnexion : efface le jeton. Les fichiers restent dans le OneDrive de l'utilisatrice.
 *  (Microsoft ne propose pas de révocation par jeton : l'accès se retire aussi sur account.live.com/consent/Manage.) */
export async function DELETE(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  await deleteOnedriveLink(u.id);
  return NextResponse.json({ ok: true });
}
