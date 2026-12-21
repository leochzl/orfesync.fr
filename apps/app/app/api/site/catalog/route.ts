import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { getSiteByUser } from '@orfesync/db-server/site';
import { LIMITS, sanitizeCatalog } from '@orfesync/site-kit';
import { siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

/**
 * Publication du catalogue par l'app : { catalog }. L'heure de publication sert de repère aux réservations
 * (une commande intégrée avant cette heure est déjà décomptée des quantités publiées).
 */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const s = await getSiteByUser(a.db, a.user.id);
  if (!s) return NextResponse.json({ error: 'Aucun site.' }, { status: 404 });
  const raw = await req.text();
  if (raw.length > LIMITS.catalogBytes) return NextResponse.json({ error: 'Catalogue trop volumineux.' }, { status: 413 });
  let body: { catalog?: unknown };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: 'JSON invalide.' }, { status: 400 }); }
  const now = new Date();
  const catalog = { ...sanitizeCatalog(body.catalog, 'app'), publishedAt: now.toISOString() };
  await a.db.update(schema.site).set({ catalog, catalogPublishedAt: now, updatedAt: now }).where(eq(schema.site.id, s.id));
  return NextResponse.json({ ok: true, products: catalog.products.length, publishedAt: catalog.publishedAt });
}
