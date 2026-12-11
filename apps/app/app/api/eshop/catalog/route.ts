import { NextResponse, type NextRequest } from 'next/server';
import { fromShopifyJson, fromSquarespaceJson, type RawTable } from '@orfesync/import';
import { getSessionUserId } from '@/server/auth-session';

export const dynamic = 'force-dynamic';

const MAX_PAGES = 20;
const MAX_BYTES = 8 * 1024 * 1024;
const UA = 'OrfeSync-catalogue/1.0 (+https://orfesync.fr)';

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
    return u;
  } catch {
    return null;
  }
}

async function getJson(url: string): Promise<unknown | null> {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
  const text = await res.text();
  if (text.length > MAX_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

type SqPage = { items?: unknown[]; pagination?: { nextPage?: boolean; nextPageUrl?: string } };

async function squarespace(u: URL): Promise<RawTable | null> {
  // Page boutique donnée, sinon les chemins usuels
  const candidates = u.pathname.length > 1 ? [u.pathname] : ['/shop', '/boutique', '/store', '/e-shop', '/eshop'];
  for (const path of candidates) {
    const pages: SqPage[] = [];
    let next: string | undefined = `${u.origin}${path}?format=json`;
    while (next && pages.length < MAX_PAGES) {
      const page = (await getJson(next)) as SqPage | null;
      if (!page?.items) break;
      pages.push(page);
      const nu: string | undefined = page.pagination?.nextPage ? page.pagination.nextPageUrl : undefined;
      next = nu ? `${u.origin}${nu}${nu.includes('?') ? '&' : '?'}format=json` : undefined;
    }
    const items = pages.flatMap((p) => p.items ?? []) as { structuredContent?: { variants?: unknown[] } }[];
    if (items.some((i) => i.structuredContent?.variants)) return fromSquarespaceJson(pages as never, `Boutique ${u.hostname}`);
  }
  return null;
}

async function shopify(u: URL): Promise<RawTable | null> {
  const pages: { products?: unknown[] }[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const p = (await getJson(`${u.origin}/products.json?limit=250&page=${page}`)) as { products?: unknown[] } | null;
    if (!p?.products?.length) break;
    pages.push(p);
    if (p.products.length < 250) break;
  }
  return pages.length ? fromShopifyJson(pages as never, `Boutique ${u.hostname}`) : null;
}

/**
 * Lecture du catalogue PUBLIC d'une boutique en ligne (docs/11_ESHOP.md §3) : ce que tout visiteur voit
 * (produits, variantes, prix, stock affiché). Aucun identifiant de la boutique n'est demandé ni conservé.
 * GET ?url=https://boutique.example.fr/shop → { platform, table }
 */
export async function GET(req: NextRequest) {
  if (!(await getSessionUserId(req))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const u = publicUrl((req.nextUrl.searchParams.get('url') ?? '').trim().slice(0, 300));
  if (!u) return NextResponse.json({ error: 'Adresse invalide. Exemple : https://votre-boutique.fr/shop' }, { status: 400 });
  const table = (await squarespace(u)) ?? (await shopify(u));
  if (!table || !table.rows.length) {
    return NextResponse.json({ error: 'Aucun catalogue lisible à cette adresse. Indiquez la page boutique (Squarespace) ou l’adresse de la boutique (Shopify), ou importez l’export produits de votre boutique.' }, { status: 404 });
  }
  return NextResponse.json({ platform: table.platform, table }, { headers: { 'cache-control': 'no-store' } });
}
