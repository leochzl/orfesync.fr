import { NextResponse, type NextRequest } from 'next/server';
import { contentFromSquarespace } from '@orfesync/site-kit';
import { siteAuth } from '@/server/site';

export const dynamic = 'force-dynamic';

const UA = 'OrfeSync-site/1.0 (+https://orfesync.fr)';
const MAX = 4 * 1024 * 1024;

/** Adresse publique acceptée : https, nom de domaine (pas d'IP, pas de réseau local). */
function publicUrl(raw: string): URL | null {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    u.protocol = 'https:';
    const h = u.hostname.toLowerCase();
    if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(h)) return null;
    u.username = '';
    u.password = '';
    u.hash = '';
    u.search = '';
    return u;
  } catch {
    return null;
  }
}

async function get(url: string, json = false): Promise<string | null> {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: json ? 'application/json' : 'text/html' }, signal: AbortSignal.timeout(15_000), redirect: 'follow' }).catch(() => null);
  if (!r?.ok) return null;
  const ct = r.headers.get('content-type') ?? '';
  if (json ? !ct.includes('json') : !ct.includes('html')) return null;
  const t = await r.text();
  return t.length > MAX ? null : t;
}

const firstOf = async (origin: string, paths: string[]) => {
  for (const p of paths) {
    const h = await get(`${origin}${p}`);
    if (h && /<main|<article/i.test(h)) return h;
  }
  return undefined;
};

/** Reprise du contenu d'un site Squarespace : { url } → { content } (images laissées sur leur CDN d'origine). */
export async function POST(req: NextRequest) {
  const a = await siteAuth(req);
  if ('error' in a) return a.error;
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  const u = publicUrl(String(url ?? ''));
  if (!u) return NextResponse.json({ error: 'Adresse invalide.' }, { status: 400 });
  const home = await get(u.origin);
  if (!home) return NextResponse.json({ error: 'Site injoignable.' }, { status: 422 });
  if (!/squarespace/i.test(home)) return NextResponse.json({ error: 'La reprise automatique ne lit que les sites Squarespace pour l’instant.' }, { status: 422 });
  const homeJsonText = await get(`${u.origin}/?format=json`, true);
  const homeJson = homeJsonText ? (() => { try { return JSON.parse(homeJsonText) as unknown; } catch { return undefined; } })() : undefined;
  const [about, contact] = await Promise.all([
    firstOf(u.origin, ['/a-propos', '/apropos', '/about', '/about-us', '/notre-histoire', '/histoire', '/atelier']),
    firstOf(u.origin, ['/contact', '/contactez-moi', '/nous-contacter']),
  ]);
  const content = contentFromSquarespace({ home, about, contact, homeJson });
  return NextResponse.json({ content, catalogUrl: `${u.origin}/shop` });
}
