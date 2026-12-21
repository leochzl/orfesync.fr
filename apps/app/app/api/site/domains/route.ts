import { NextResponse, type NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSiteByUser } from '@orfesync/db-server/site';
import { matchHost, normalizeHostname } from '@orfesync/site-kit';
import { registerHostname, removeHostname, siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

const MAX_DOMAINS = 5;
const domainView = (d: typeof schema.siteDomain.$inferSelect) => ({ hostname: d.hostname, status: d.status, records: d.records, error: d.error });

/** Ajoute un domaine personnalisé : { hostname } → enregistrements DNS à poser. */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const { hostname } = (await req.json().catch(() => ({}))) as { hostname?: string };
  const host = normalizeHostname(String(hostname ?? ''));
  if (!host) return NextResponse.json({ error: 'Nom de domaine invalide (exemple : www.monatelier.fr).' }, { status: 400 });
  if (matchHost(host, process.env.SITES_ROOT_DOMAIN ?? 'orfesync.fr').kind !== 'custom') return NextResponse.json({ error: 'Votre adresse en orfesync.fr est déjà active : saisissez votre propre domaine.' }, { status: 400 });
  const mine = await a.db.select().from(schema.siteDomain).where(eq(schema.siteDomain.siteId, s.id));
  if (mine.some((d) => d.hostname === host)) return NextResponse.json({ domain: domainView(mine.find((d) => d.hostname === host)!) });
  if (mine.length >= MAX_DOMAINS) return NextResponse.json({ error: `${MAX_DOMAINS} domaines au plus.` }, { status: 400 });
  const [taken] = await a.db.select().from(schema.siteDomain).where(eq(schema.siteDomain.hostname, host));
  if (taken) return NextResponse.json({ error: 'Ce domaine est déjà relié à un autre site OrfèSync. Écrivez-nous s’il est bien à vous.' }, { status: 409 });
  try {
    const { cfId, records } = await registerHostname(host);
    const [row] = await a.db.insert(schema.siteDomain).values({ hostname: host, siteId: s.id, cfHostnameId: cfId, records }).returning();
    return NextResponse.json({ domain: domainView(row!) });
  } catch (e) {
    console.error('[site domain]', e);
    return NextResponse.json({ error: 'Le domaine n’a pas pu être enregistré. Réessayez dans un instant.' }, { status: 502 });
  }
}

/** Retire un domaine : ?hostname= (le sous-domaine orfesync.fr, lui, ne se retire jamais). */
export async function DELETE(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const host = normalizeHostname(req.nextUrl.searchParams.get('hostname') ?? '');
  if (!host) return NextResponse.json({ error: 'Nom de domaine invalide.' }, { status: 400 });
  const [d] = await a.db.select().from(schema.siteDomain).where(and(eq(schema.siteDomain.siteId, s.id), eq(schema.siteDomain.hostname, host)));
  if (!d) return NextResponse.json({ ok: true });
  await removeHostname(d.cfHostnameId);
  await a.db.delete(schema.siteDomain).where(eq(schema.siteDomain.hostname, host));
  if (s.primaryHost === host) await a.db.update(schema.site).set({ primaryHost: null, updatedAt: new Date() }).where(eq(schema.site.id, s.id));
  return NextResponse.json({ ok: true });
}
