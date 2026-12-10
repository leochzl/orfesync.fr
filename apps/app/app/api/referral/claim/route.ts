import { NextResponse, type NextRequest } from 'next/server';
import { claimReferral } from '@orfesync/db-server';
import { getSessionUserId } from '@/server/auth-session';
import { getDb } from '@/server/publications';

export const dynamic = 'force-dynamic';

/**
 * Le compte connecté déclare son parrain : POST { code, source? } → { ok, trialEndsAt? }.
 * Idempotent (un seul parrain par compte), refuse l'auto-parrainage et les comptes de plus de 30 jours.
 * Le bonus (essai prolongé) est calculé ici, jamais par l'app.
 */
export async function POST(req: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: 'Parrainage indisponible.' }, { status: 503 });
  const userId = await getSessionUserId(req);
  if (!userId || userId.startsWith('dev-')) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { code?: unknown; source?: unknown };
  const r = await claimReferral(getDb(), userId, b.code, typeof b.source === 'string' ? b.source : null).catch((e: unknown) => {
    console.error('[referral] claim', (e as Error).message);
    return { ok: false as const, error: 'Parrainage impossible pour le moment.' };
  });
  if (!r.ok) return NextResponse.json(r, { status: 400 });
  return NextResponse.json(r, { headers: { 'cache-control': 'no-store' } });
}
