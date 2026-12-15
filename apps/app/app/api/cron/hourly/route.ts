import { NextResponse, type NextRequest } from 'next/server';
import { createDb, markCronRun } from '@orfesync/db-server';
import { flushSaleNotices } from '@/server/sale-notice';

export const dynamic = 'force-dynamic';

/**
 * Tâche horaire (Cron Trigger Cloudflare, `0 * * * *` → custom-worker.mjs) : e-mails « vente déclarée » à l'atelier
 * restés en attente (un par heure au plus, docs/15_CATALOGUE_DEPOT.md §5.1).
 */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!process.env.DATABASE_URL) return NextResponse.json({ ok: true, notices: 0 });
  const db = createDb(process.env.DATABASE_URL);
  const notices = await flushSaleNotices(db).catch((e) => { console.error('[cron:hourly]', e); return 0; });
  await markCronRun(db, 'hourly', { notices });
  return NextResponse.json({ ok: true, notices });
}
