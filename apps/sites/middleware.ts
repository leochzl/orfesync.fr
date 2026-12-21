/**
 * Aiguillage multi-sites : le nom d'hôte devient le premier segment interne (`/shop` sur capobianco.orfesync.fr →
 * `/capobianco.orfesync.fr/shop`, servi par `app/[host]/…`). Le site lui-même est retrouvé en base par les pages.
 *
 * `?apercu={jeton}` : pose le cookie d'aperçu (httpOnly, propre à l'hôte), puis redirige vers l'adresse sans le jeton.
 * Le jeton est vérifié par les pages (comparaison avec `site.previewToken`), jamais ici.
 *
 * Fichier `middleware.ts` (runtime edge) et non `proxy.ts` : Next 16 a renommé la convention, mais `proxy` impose le
 * runtime Node.js, dont la prise en charge par OpenNext Cloudflare est encore expérimentale. Ce middleware ne fait
 * que réécrire : pas d'accès base.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { isLocalHost, normalizeHost, PREVIEW_COOKIE, PREVIEW_PARAM } from './src/core/host';

export function middleware(request: NextRequest) {
  const host = normalizeHost(request.headers.get('host'));
  if (!host) return new NextResponse('Adresse invalide', { status: 400 });

  const token = request.nextUrl.searchParams.get(PREVIEW_PARAM);
  if (token) {
    const clean = request.nextUrl.clone();
    clean.searchParams.delete(PREVIEW_PARAM);
    // Adresse publique (pas l'URL interne du serveur de dev) : on reconstruit à partir de l'en-tête Host.
    const target = `${clean.pathname}${clean.search}`;
    const res = NextResponse.redirect(new URL(target, `${isLocalHost(host) ? 'http' : 'https'}://${request.headers.get('host')}`), 303);
    if (/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
      res.cookies.set(PREVIEW_COOKIE, token, { httpOnly: true, secure: !isLocalHost(host), sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
    }
    res.headers.set('X-Robots-Tag', 'noindex');
    return res;
  }

  const url = request.nextUrl.clone();
  // Adresse demandée, pour la redirection vers le domaine principal (faite par les pages, qui connaissent le site).
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-orfe-path', `${url.pathname}${url.search}`);
  url.pathname = `/${host}${url.pathname === '/' ? '' : url.pathname}`;
  return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
}

export const config = {
  // Ni les fichiers internes de Next, ni l'API (qui lit l'en-tête Host elle-même), ni les fichiers statiques communs.
  matcher: ['/((?!_next/|api/|_static/).*)'],
};
