import { NextResponse, type NextRequest } from 'next/server';
import { REFERRAL, referralStats } from '@orfesync/db-server';
import { getSessionUserId } from '@/server/auth-session';
import { getDb } from '@/server/publications';
import { codeFor, refLink } from '@/server/referral';

export const dynamic = 'force-dynamic';

/**
 * Parrainage de l'atelier connecté (docs/9_PROPAGATION.md §5) : code (créé à la demande), lien, compteurs.
 * GET ?hint=Nom%20de%20l%27atelier → { code, url, stats: { signups, subscribers, monthsEarned }, rules }
 */
export async function GET(req: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: 'Parrainage indisponible sur ce serveur.' }, { status: 503 });
  const userId = await getSessionUserId(req);
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const hint = (req.nextUrl.searchParams.get('hint') ?? '').slice(0, 80);
  const db = getDb();
  const code = await codeFor(db, userId, hint || null);
  if (!code) return NextResponse.json({ error: 'Code indisponible pour le moment.' }, { status: 500 });
  const stats = await referralStats(db, userId);
  return NextResponse.json(
    {
      code,
      url: refLink(code, 'parrainage'),
      qrUrl: refLink(code, 'qr'),
      stats,
      rules: { referredBonusDays: REFERRAL.referredBonusDays, referrerRewardCents: REFERRAL.referrerRewardCents, yearlyCap: REFERRAL.yearlyCap },
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
