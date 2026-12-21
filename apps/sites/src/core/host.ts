/** Noms d'hôte et origines des sites (docs/17_SITE_BOUTIQUE.md §3). Sans dépendance serveur : utilisé aussi par le middleware. */

export const PREVIEW_COOKIE = 'orfe_apercu';
export const PREVIEW_PARAM = 'apercu';

/** `Capobianco.Localhost:6303` → `capobianco.localhost` ; null si le nom n'est pas un nom d'hôte plausible. */
export function normalizeHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const host = raw.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host) || host.startsWith('.') || host.includes('..')) return null;
  return host;
}

export const isLocalHost = (host: string) => host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1';

/** Origine publique d'un site à partir de l'en-tête Host (http en local, https partout ailleurs). */
export function originFor(hostHeader: string): string {
  const host = normalizeHost(hostHeader) ?? 'localhost';
  if (isLocalHost(host)) {
    const port = /:(\d+)$/.exec(hostHeader.trim())?.[1];
    return `http://${host}${port ? `:${port}` : ''}`;
  }
  return `https://${host}`;
}
