import { NextResponse, type NextRequest } from 'next/server';
import { createDb, schema } from '@orfesync/db-server';
import { requireUser } from '@/server/session';
import { publicOrigin } from '@/server/public-origin';
import { ensureFolder, exchangeCode, getLink, openToken, sealToken } from '@/server/drive';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const base = publicOrigin(req);
  const [state, back] = (req.cookies.get('ofs-drive-state')?.value ?? '').split('.');
  const dest = (q: string) => new URL(back === 'bienvenue' ? `/bienvenue?drive=${q}` : `/reglages?onglet=stockage&drive=${q}`, base);
  const u = await requireUser(req);
  if (!u) return NextResponse.redirect(new URL('/login', base));
  const p = req.nextUrl.searchParams;
  if (p.get('error')) return NextResponse.redirect(dest('refuse'));
  if (!state || p.get('state') !== state || !p.get('code')) return NextResponse.redirect(dest('erreur'));
  try {
    const t = await exchangeCode(p.get('code')!, base);
    if (!t.scope.includes('drive.file')) return NextResponse.redirect(dest('permission'));
    const existing = await getLink(u.id);
    const refresh = t.refresh_token ?? (existing ? openToken(existing.refreshTokenEnc) : undefined);
    if (!refresh) return NextResponse.redirect(dest('erreur'));
    let email: string | null = null;
    if (t.id_token) {
      try { email = (JSON.parse(Buffer.from(t.id_token.split('.')[1]!, 'base64url').toString()) as { email?: string }).email ?? null; } catch { /* ignore */ }
    }
    const folderId = await ensureFolder(t.access_token);
    const values = { googleEmail: email, refreshTokenEnc: sealToken(refresh), folderId, updatedAt: new Date() };
    await createDb(process.env.DATABASE_URL!).insert(schema.driveLink).values({ userId: u.id, ...values }).onConflictDoUpdate({ target: schema.driveLink.userId, set: values });
    const res = NextResponse.redirect(dest('ok'));
    res.cookies.delete({ name: 'ofs-drive-state', path: '/api/drive' });
    return res;
  } catch (e) {
    console.error('[drive callback]', (e as Error).message);
    return NextResponse.redirect(dest('erreur'));
  }
}
