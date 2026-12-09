import { NextResponse, type NextRequest } from 'next/server';
import { requireUser } from '@/server/session';
import { NC_METHODS, nextcloudDestination, nextcloudTarget } from '@/server/nextcloud-target';

export const dynamic = 'force-dynamic';

/**
 * Relais Nextcloud (WebDAV + Login Flow v2).
 * Nextcloud n'envoie pas d'en-têtes CORS : le navigateur ne peut pas lui parler directement.
 * Ce relais transmet la requête telle quelle, sans rien stocker ni journaliser. Les fichiers qui transitent
 * sont des .orfe DÉJÀ CHIFFRÉS sur l'appareil ; le mot de passe d'application reste sur l'appareil
 * et n'est utilisé ici que le temps de la requête.
 *
 * Garde-fous (anti-SSRF) : utilisatrice connectée, HTTPS obligatoire en production, pas d'adresse interne,
 * chemins Nextcloud uniquement, méthodes limitées, pas de suivi de redirection.
 */
export async function POST(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const url = nextcloudTarget(req.headers.get('x-nc-url'), process.env.NODE_ENV !== 'production');
  const method = (req.headers.get('x-nc-method') ?? 'GET').toUpperCase();
  if (!url || !NC_METHODS.has(method)) return NextResponse.json({ error: 'forbidden-target' }, { status: 400 });
  if (method === 'POST' && !/\/login\/v2(\/poll)?$/.test(url.pathname)) return NextResponse.json({ error: 'forbidden-target' }, { status: 400 });

  const headers: Record<string, string> = { 'user-agent': 'OrfèSync', 'ocs-apirequest': 'true', accept: req.headers.get('accept') ?? '*/*' };
  const auth = req.headers.get('x-nc-auth');
  if (auth) headers.authorization = auth;
  const ct = req.headers.get('content-type');
  if (ct) headers['content-type'] = ct;
  const depth = req.headers.get('depth');
  if (depth === '0' || depth === '1') headers.depth = depth;
  if (method === 'MOVE') {
    const dest = nextcloudDestination(req.headers.get('x-nc-destination'), url, process.env.NODE_ENV !== 'production');
    if (!dest || !/\/remote\.php\/dav\/files\//.test(url.pathname)) return NextResponse.json({ error: 'forbidden-target' }, { status: 400 });
    headers.destination = dest.href;
    headers.overwrite = 'F';
  }

  const body = method === 'GET' || method === 'DELETE' || method === 'MKCOL' || method === 'MOVE' ? undefined : await req.arrayBuffer();
  let r: Response;
  try {
    r = await fetch(url, { method, headers, body, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(60_000) });
  } catch {
    return NextResponse.json({ error: 'unreachable' }, { status: 502 });
  }
  const out = new Headers({ 'cache-control': 'no-store', 'x-nc-status': String(r.status) });
  const rct = r.headers.get('content-type');
  if (rct) out.set('content-type', rct);
  // statut d'origine renvoyé tel quel (207 multistatus, 404, 401…) — les redirections ne sont jamais suivies
  return new Response(r.status >= 300 && r.status < 400 ? null : r.body, { status: r.status >= 300 && r.status < 400 ? 502 : r.status, headers: out });
}
