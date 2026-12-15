import { NextResponse, type NextRequest } from 'next/server';
import { findLive, getDb } from '@/server/publications';
import { publicOrigin } from '@/server/public-origin';
import { qrPng } from '@/server/qr-png';

export const dynamic = 'force-dynamic';

/**
 * QR code (PNG) d'une page publiée : `/api/qr/{jeton}` → QR vers la page de gestion (`/depot/{jeton}`) ou le
 * catalogue (`/c/{jeton}`). Seulement pour une publication active : le jeton reste le secret (docs/15_CATALOGUE_DEPOT.md §7.3).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const token = jeton.replace(/\.png$/, '');
  if (!process.env.DATABASE_URL || !/^[\w-]{20,100}$/.test(token)) return new NextResponse(null, { status: 404 });
  const pub = await findLive(getDb(), { token }).catch(() => null);
  const path = pub?.kind === 'consignment_portal' ? `/depot/${token}` : pub?.kind === 'consignment_catalog' ? `/c/${token}` : null;
  if (!path) return new NextResponse(null, { status: 404 });
  const png = await qrPng(`${publicOrigin(req)}${path}`);
  return new NextResponse(png as BodyInit, {
    headers: { 'content-type': 'image/png', 'cache-control': 'private, max-age=86400', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' },
  });
}
