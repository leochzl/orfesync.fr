import { NextResponse, type NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSiteByUser } from '@orfesync/db-server/site';
import { normalizeHostname } from '@orfesync/site-kit';
import { checkHostname, siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/** Vérifie un domaine (DNS public, puis certificat) : { hostname } → { domain }. */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const { hostname } = (await req.json().catch(() => ({}))) as { hostname?: string };
  const host = normalizeHostname(String(hostname ?? ''));
  const [d] = host ? await a.db.select().from(schema.siteDomain).where(and(eq(schema.siteDomain.siteId, s.id), eq(schema.siteDomain.hostname, host))) : [];
  if (!d) return NextResponse.json({ error: 'Domaine introuvable.' }, { status: 404 });
  let r: Awaited<ReturnType<typeof checkHostname>>;
  try {
    r = await checkHostname(d.hostname, d.cfHostnameId);
  } catch (e) {
    console.error('[site domain check]', e);
    r = { status: 'error', error: 'Vérification impossible pour le moment.' };
  }
  const [row] = await a.db.update(schema.siteDomain).set({ status: r.status, error: r.error, lastCheckAt: new Date() }).where(eq(schema.siteDomain.hostname, d.hostname)).returning();
  return NextResponse.json({ domain: { hostname: row!.hostname, status: row!.status, records: row!.records, error: row!.error } });
}
