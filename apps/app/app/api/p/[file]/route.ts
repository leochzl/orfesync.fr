import { NextResponse, type NextRequest } from 'next/server';
import { getS3, s3Get } from '@/server/storage';
import { PUBLIC_MIME, PUBLIC_PHOTO_RE, publicPhotoKey, type PublicExt } from '@/server/public-photos';

/**
 * Lecture publique d'une photo envoyée vers la boutique en ligne (`/api/p/{sha256}.jpg`, voir /api/eshop/photos).
 * Adresse = empreinte du contenu : immuable, mise en cache longue, impossible à deviner.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!PUBLIC_PHOTO_RE.test(file) || !getS3()) return new NextResponse(null, { status: 404 });
  let r: Response;
  const ext = file.slice(65) as PublicExt;
  try { r = await s3Get(publicPhotoKey(file.slice(0, 64), ext)); } catch { return new NextResponse(null, { status: 503 }); }
  if (!r.ok) return new NextResponse(null, { status: r.status === 404 ? 404 : 503 });
  return new NextResponse(r.body, {
    headers: { 'content-type': PUBLIC_MIME[ext], 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*', 'x-robots-tag': 'noindex' },
  });
}
