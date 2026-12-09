import { NextResponse, type NextRequest } from 'next/server';
import { createDb, schema } from '@orfesync/db-server';
import { getSessionUserId } from '@/server/auth-session';

export const dynamic = 'force-dynamic';

const STATES = new Set(['idle', 'syncing', 'offline', 'error', 'needs-remote', 'foreign']);
const MODES = new Set(['cloud', 'drive', 'onedrive', 'nextcloud', 'local']);
const date = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v) : null);

/** Signal de vie de la synchro d'un appareil (dates et état seulement), visible dans l'admin pour aider au support. */
export async function POST(req: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.json({ ok: true });
  const userId = await getSessionUserId(req);
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const deviceId = typeof b.deviceId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(b.deviceId) ? b.deviceId : null;
  if (!deviceId) return NextResponse.json({ error: 'bad device' }, { status: 400 });
  const row = {
    userId,
    deviceId,
    label: typeof b.label === 'string' ? b.label.slice(0, 60) : null,
    mode: typeof b.mode === 'string' && MODES.has(b.mode) ? b.mode : null,
    state: typeof b.state === 'string' && STATES.has(b.state) ? b.state : null,
    lastSyncAt: date(b.lastSyncAt),
    lastExportAt: date(b.lastExportAt),
    lastSeenAt: new Date(),
  };
  await createDb(process.env.DATABASE_URL)
    .insert(schema.deviceHeartbeat)
    .values(row)
    .onConflictDoUpdate({ target: [schema.deviceHeartbeat.userId, schema.deviceHeartbeat.deviceId], set: { label: row.label, mode: row.mode, state: row.state, lastSyncAt: row.lastSyncAt, lastExportAt: row.lastExportAt, lastSeenAt: row.lastSeenAt } });
  return NextResponse.json({ ok: true });
}
