import { NextResponse, type NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSiteByUser } from '@orfesync/db-server/site';
import { normalizeHostname } from '@orfesync/site-kit';
import { mySite, siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/** Adresse principale : { hostname } (domaine actif) ou { hostname: null } (sous-domaine orfesync.fr). */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const { hostname } = (await req.json().catch(() => ({}))) as { hostname?: string | null };
  let primary: string | null = null;
  if (hostname) {
    const host = normalizeHostname(hostname);
    const [d] = host ? await a.db.select().from(schema.siteDomain).where(and(eq(schema.siteDomain.siteId, s.id), eq(schema.siteDomain.hostname, host))) : [];
    if (!d) return NextResponse.json({ error: 'Domaine introuvable.' }, { status: 404 });
    if (d.status !== 'active') return NextResponse.json({ error: 'Ce domaine n’est pas encore actif : vérifiez-le d’abord.' }, { status: 409 });
    primary = d.hostname;
  }
  await a.db.update(schema.site).set({ primaryHost: primary, updatedAt: new Date() }).where(eq(schema.site.id, s.id));
  return NextResponse.json({ site: await mySite(a.db, (await getSiteByUser(a.db, a.user.id))!) });
}
