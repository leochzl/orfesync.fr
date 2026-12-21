import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSiteByUser, isSlugTaken } from '@orfesync/db-server/site';
import { checkSlug, defaultContent, defaultSettings, sanitizeContent, sanitizeSettings, SLUG_MESSAGES } from '@orfesync/site-kit';
import { mySite, newSecret, siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

const THEMES = ['capobianco'] as const;

/** Mon site (docs/17_SITE_BOUTIQUE.md §12). */
export async function GET(req: NextRequest) {
  const a = await siteAuth(req, false);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  return NextResponse.json({ offer: a.offer, site: s ? await mySite(a.db, s) : null }, { headers: { 'cache-control': 'no-store' } });
}

/** Création : { slug, name }. Le sous-domaine est permanent. */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const body = (await req.json().catch(() => ({}))) as { slug?: string; name?: string };
  if (await getSiteByUser(a.db, a.user.id)) return NextResponse.json({ error: 'Votre site existe déjà.' }, { status: 409 });
  const c = checkSlug(String(body.slug ?? ''));
  if (!c.ok) return NextResponse.json({ error: SLUG_MESSAGES[c.reason] }, { status: 400 });
  if (await isSlugTaken(a.db, c.slug)) return NextResponse.json({ error: SLUG_MESSAGES.taken }, { status: 409 });
  const name = String(body.name ?? '').trim().slice(0, 120) || a.user.name;
  const settings = defaultSettings();
  settings.legal.email = a.user.email;
  try {
    await a.db.insert(schema.site).values({ id: crypto.randomUUID(), userId: a.user.id, slug: c.slug, previewToken: newSecret(), content: defaultContent(name), settings });
  } catch (e) {
    if ((e as { cause?: { code?: string } }).cause?.code === '23505' || (e as { code?: string }).code === '23505') return NextResponse.json({ error: SLUG_MESSAGES.taken }, { status: 409 });
    throw e;
  }
  return NextResponse.json({ site: await mySite(a.db, (await getSiteByUser(a.db, a.user.id))!) });
}

/** Mise à jour : { content?, settings?, theme? } — publiés aussitôt, après contrôle. */
export async function PATCH(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const raw = await req.text();
  if (raw.length > 600_000) return NextResponse.json({ error: 'Contenu trop volumineux.' }, { status: 413 });
  const body = (() => { try { return JSON.parse(raw) as { content?: unknown; settings?: unknown; theme?: unknown }; } catch { return null; } })();
  if (!body) return NextResponse.json({ error: 'JSON invalide.' }, { status: 400 });
  const patch: Partial<typeof schema.site.$inferInsert> = { updatedAt: new Date() };
  if (body.content !== undefined) {
    patch.content = sanitizeContent(body.content, (s.content as { brand?: { name?: string } }).brand?.name);
    patch.contentPublishedAt = new Date();
  }
  if (body.settings !== undefined) patch.settings = sanitizeSettings(body.settings);
  if (typeof body.theme === 'string' && (THEMES as readonly string[]).includes(body.theme)) patch.theme = body.theme;
  await a.db.update(schema.site).set(patch).where(eq(schema.site.id, s.id));
  return NextResponse.json({ site: await mySite(a.db, (await getSiteByUser(a.db, a.user.id))!) });
}
