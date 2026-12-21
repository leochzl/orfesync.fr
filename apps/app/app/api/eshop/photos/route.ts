import { NextResponse, type NextRequest } from 'next/server';
import { getS3, s3Put } from '@/server/storage';
import { getSessionUserId } from '@/server/auth-session';
import { PUBLIC_MIME, PUBLIC_PHOTO_RE, publicPhotoKey, sniffImage } from '@/server/public-photos';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 6 * 1024 * 1024;

/**
 * Photo envoyée vers la boutique en ligne (docs/11_ESHOP.md §5) : copiée sur R2 sous un nom qui est son empreinte
 * SHA-256 (`pub/eshop/{sha256}.jpg`), lisible par la boutique à l'adresse `/api/p/{sha256}.jpg` le temps qu'elle
 * l'importe. Session requise ; l'empreinte est vérifiée ici (personne ne peut remplacer la photo d'un autre).
 * PUT ?h={sha256} (corps : JPEG, ou PNG / WebP pour un logo transparent) → { url }
 */
export async function PUT(req: NextRequest) {
  if (!getS3()) return NextResponse.json({ error: 'Stockage indisponible.' }, { status: 503 });
  if (!(await getSessionUserId(req))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const h = (req.nextUrl.searchParams.get('h') ?? '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(h)) return NextResponse.json({ error: 'Empreinte invalide.' }, { status: 400 });
  const body = new Uint8Array(await req.arrayBuffer());
  if (!body.byteLength || body.byteLength > MAX_BYTES) return NextResponse.json({ error: 'Photo trop lourde.' }, { status: 413 });
  const ext = sniffImage(body);
  if (!ext) return NextResponse.json({ error: 'JPEG, PNG ou WebP attendu.' }, { status: 415 });
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', body)).toString('hex');
  if (digest !== h) return NextResponse.json({ error: 'Empreinte différente du contenu.' }, { status: 400 });
  try {
    await s3Put(publicPhotoKey(h, ext), body, PUBLIC_MIME[ext]);
  } catch (e) {
    console.error('[eshop-photos]', (e as Error).message);
    return NextResponse.json({ error: 'Stockage indisponible.' }, { status: 503 });
  }
  return NextResponse.json({ url: `${req.nextUrl.origin}/api/p/${h}.${ext}` }, { headers: { 'cache-control': 'no-store' } });
}
