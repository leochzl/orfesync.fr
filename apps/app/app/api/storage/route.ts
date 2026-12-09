import { NextResponse, type NextRequest } from 'next/server';
import { BACKUP_NAME_RE, backupPrefix, getS3, MAX_BACKUP_BYTES, s3Delete, s3Get, s3List, s3Put } from '@/server/storage';
import { getSessionUserId } from '@/server/auth-session';

export const dynamic = 'force-dynamic';

/**
 * Cloud OrfèSync : dossier de sauvegarde du compte connecté sur R2 (users/{id}/sauvegardes/).
 * GET sans nom = liste ; GET/PUT/DELETE ?name= = un fichier. Le préfixe du compte est imposé ici, jamais par le client.
 */
async function guard(req: NextRequest) {
  if (!getS3()) return { error: NextResponse.json({ error: 'storage-not-configured' }, { status: 503 }) };
  const userId = await getSessionUserId(req);
  if (!userId) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) };
  const name = req.nextUrl.searchParams.get('name');
  if (name !== null && !BACKUP_NAME_RE.test(name)) return { error: NextResponse.json({ error: 'bad-name' }, { status: 400 }) };
  return { prefix: backupPrefix(userId), name };
}

const noStore = { 'cache-control': 'no-store' };

/** Stockage injoignable ou mal configuré (bucket absent, clés refusées) : 503 explicite plutôt qu'un 500. */
function unavailable(e: unknown) {
  console.error('[storage]', (e as Error).message);
  return NextResponse.json({ error: 'storage-unavailable', message: 'Le Cloud OrfèSync est momentanément indisponible. Vos données restent sur cet appareil.' }, { status: 503 });
}

export async function GET(req: NextRequest) {
  const g = await guard(req);
  if ('error' in g) return g.error;
  if (!g.name) {
    let list;
    try { list = await s3List(g.prefix); } catch (e) { return unavailable(e); }
    const files = list.map((f) => ({ name: f.key.slice(g.prefix.length), modified: f.modified, size: f.size })).filter((f) => BACKUP_NAME_RE.test(f.name));
    return NextResponse.json({ files }, { headers: noStore });
  }
  let r: Response;
  try { r = await s3Get(g.prefix + g.name); } catch (e) { return unavailable(e); }
  if (r.status === 404) return NextResponse.json({ error: 'not-found' }, { status: 404 });
  if (!r.ok) return unavailable(new Error(`S3 get ${r.status}`));
  return new NextResponse(r.body, { headers: { ...noStore, 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } });
}

export async function PUT(req: NextRequest) {
  const g = await guard(req);
  if ('error' in g) return g.error;
  if (!g.name) return NextResponse.json({ error: 'name-required' }, { status: 400 });
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_BACKUP_BYTES) return NextResponse.json({ error: 'too-large' }, { status: 413 });
  try { await s3Put(g.prefix + g.name, body, g.name.endsWith('.json') ? 'application/json' : 'application/octet-stream'); } catch (e) { return unavailable(e); }
  return NextResponse.json({ ok: true }, { headers: noStore });
}

export async function DELETE(req: NextRequest) {
  const g = await guard(req);
  if ('error' in g) return g.error;
  if (!g.name) return NextResponse.json({ error: 'name-required' }, { status: 400 });
  try { await s3Delete(g.prefix + g.name); } catch (e) { return unavailable(e); }
  return NextResponse.json({ ok: true }, { headers: noStore });
}
