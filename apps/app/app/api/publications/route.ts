import { SLUG_RE, checkShowcase } from '@orfesync/db-server/showcase';
import { NextResponse, type NextRequest } from 'next/server';
import { getSessionUserId } from '@/server/auth-session';
import { getDb, revokePublication, upsertPublication, type PublicationKind } from '@/server/publications';
import { publicOrigin } from '@/server/public-origin';

export const dynamic = 'force-dynamic';

/**
 * Publications de l'atelier (docs/2_ARCHITECTURE.md §5.4) — seule donnée métier envoyée au serveur.
 *
 * POST { kind, refId, payload, expiresAt?, slug? } → { id, token, url }
 *   Publie ou met à jour l'objet `refId` (une publication par objet et par type ; le jeton ne change pas).
 *   `payload` = contenu MINIMAL déjà filtré par l'app (≤ 1 Mo). Si le payload porte `publishedAt`, le serveur
 *   le remplace par son heure (référence commune avec les événements du portail).
 *   `url` : lien public pour les types qui en ont un (gestion du dépôt : /depot/{jeton}, catalogue : /c/{jeton}), sinon null.
 * DELETE ?kind=…&refId=… (ou corps JSON identique) → { ok: true } : retrait immédiat (le lien ne répond plus).
 */
const KINDS: readonly PublicationKind[] = ['showcase', 'consignment_portal', 'consignment_catalog', 'sent_invoice'];
const MAX_BYTES = 1_000_000;

const isKind = (k: unknown): k is PublicationKind => typeof k === 'string' && (KINDS as readonly string[]).includes(k);
const isRef = (r: unknown): r is string => typeof r === 'string' && /^[\w-]{1,100}$/.test(r);

function pathFor(kind: PublicationKind, token: string, slug?: string | null): string | null {
  if (kind === 'consignment_portal') return `/depot/${token}`;
  if (kind === 'consignment_catalog') return `/c/${token}`;
  return null;
}

async function auth(req: NextRequest) {
  if (!process.env.DATABASE_URL) return { error: NextResponse.json({ error: 'Publication indisponible.' }, { status: 503 }) } as const;
  const userId = await getSessionUserId(req);
  if (!userId) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) } as const;
  return { userId } as const;
}

export async function POST(req: NextRequest) {
  const a = await auth(req);
  if ('error' in a) return a.error;
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return NextResponse.json({ error: 'Contenu trop volumineux.' }, { status: 413 });
  let body: { kind?: unknown; refId?: unknown; payload?: unknown; expiresAt?: unknown; slug?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'JSON invalide.' }, { status: 400 });
  }
  if (!isKind(body.kind) || !isRef(body.refId)) return NextResponse.json({ error: 'kind ou refId invalide.' }, { status: 400 });
  if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) return NextResponse.json({ error: 'payload invalide.' }, { status: 400 });
  let expiresAt: Date | null = null;
  if (body.expiresAt != null) {
    expiresAt = new Date(String(body.expiresAt));
    if (Number.isNaN(expiresAt.getTime())) return NextResponse.json({ error: 'expiresAt invalide.' }, { status: 400 });
  }
  const slug = typeof body.slug === 'string' && /^[a-z0-9-]{2,60}$/.test(body.slug) ? body.slug : null;
  if (body.kind === 'showcase') {
    if (!slug || !SLUG_RE.test(slug)) return NextResponse.json({ error: 'Adresse de vitrine invalide (lettres minuscules, chiffres et tirets).' }, { status: 400 });
    const errors = checkShowcase(body.payload);
    if (errors.length) return NextResponse.json({ error: errors.join(' ') }, { status: 400 });
  }
  const payload = { ...(body.payload as Record<string, unknown>) };
  if ('publishedAt' in payload) payload.publishedAt = new Date().toISOString();
  try {
    const { id, token } = await upsertPublication(getDb(), a.userId, { kind: body.kind, refId: body.refId, payload, slug, expiresAt });
    const path = pathFor(body.kind, token, slug);
    const web = (process.env.NEXT_PUBLIC_WEB_URL ?? 'https://orfesync.fr').replace(/\/$/, '');
    const url = body.kind === 'showcase' ? `${web}/a/${slug}` : path ? `${publicOrigin(req)}${path}` : null;
    return NextResponse.json({ id, token, url });
  } catch (e) {
    if ((e as { code?: string; cause?: { code?: string } }).code === '23505' || (e as { cause?: { code?: string } }).cause?.code === '23505')
      return NextResponse.json({ error: 'Cette adresse de vitrine est déjà prise : choisissez-en une autre.' }, { status: 409 });
    console.error('publication', e);
    return NextResponse.json({ error: 'Publication impossible pour le moment.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const a = await auth(req);
  if ('error' in a) return a.error;
  const q = req.nextUrl.searchParams;
  const body = (await req.json().catch(() => ({}))) as { kind?: unknown; refId?: unknown };
  const kind = q.get('kind') ?? body.kind;
  const refId = q.get('refId') ?? body.refId;
  if (!isKind(kind) || !isRef(refId)) return NextResponse.json({ error: 'kind ou refId invalide.' }, { status: 400 });
  await revokePublication(getDb(), a.userId, kind, refId);
  return NextResponse.json({ ok: true });
}
