/** Adresses des sites : slug de sous-domaine, résolution d'un nom d'hôte (docs/17_SITE_BOUTIQUE.md §3). */

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/** Sous-domaines jamais attribués à un atelier. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'app', 'www', 'management', 'admin', 'api', 'mail', 'email', 'smtp', 'imap', 'pop', 'ftp', 'send', 'bounce',
  'sites', 'site', 'domains', 'domain', 'static', 'cdn', 'assets', 'img', 'images', 'media', 'files', 'blog', 'aide',
  'help', 'support', 'status', 'docs', 'doc', 'orfesync', 'orfe', 'demo', 'test', 'staging', 'preview', 'dev', 'beta',
  'shop', 'boutique', 'store', 'pay', 'paiement', 'checkout', 'account', 'compte', 'login', 'auth', 'id', 'sso',
  'webhook', 'webhooks', 'hooks', 'cron', 'internal', 'root', 'ns1', 'ns2', 'mx', 'autodiscover', 'autoconfig',
]);

export type SlugCheck = { ok: true; slug: string } | { ok: false; reason: 'empty' | 'format' | 'length' | 'reserved' };

/** « Atelier Capobianco » → « atelier-capobianco » (accents retirés, 40 caractères au plus). */
export function slugify(input: string, max = 40): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

export function checkSlug(raw: string): SlugCheck {
  const slug = raw.trim().toLowerCase();
  if (!slug) return { ok: false, reason: 'empty' };
  if (slug.length < 3 || slug.length > 40) return { ok: false, reason: 'length' };
  if (!SLUG_RE.test(slug) || slug.includes('--')) return { ok: false, reason: 'format' };
  if (RESERVED_SLUGS.has(slug)) return { ok: false, reason: 'reserved' };
  return { ok: true, slug };
}

export const SLUG_MESSAGES: Record<Exclude<SlugCheck, { ok: true }>['reason'] | 'taken', string> = {
  empty: 'Choisissez une adresse.',
  length: 'Entre 3 et 40 caractères.',
  format: 'Lettres minuscules, chiffres et tirets seulement (pas de tiret au début ni à la fin).',
  reserved: 'Cette adresse est réservée : choisissez-en une autre.',
  taken: 'Cette adresse est déjà prise : choisissez-en une autre.',
};

export type HostMatch = { kind: 'subdomain'; slug: string } | { kind: 'custom'; host: string } | { kind: 'root' };

/**
 * Nom d'hôte → site. `capobianco.orfesync.fr` (et en dev `capobianco.localhost`) → sous-domaine ;
 * `orfesync.fr`, `www.orfesync.fr`, sous-domaines réservés → root (pas un site d'atelier) ; tout autre nom → domaine personnalisé.
 */
export function matchHost(rawHost: string, rootDomain: string): HostMatch {
  const host = rawHost.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  const roots = [rootDomain.toLowerCase(), 'localhost'];
  for (const root of roots) {
    if (host === root) return { kind: 'root' };
    if (host.endsWith(`.${root}`)) {
      const sub = host.slice(0, -root.length - 1);
      if (sub.includes('.')) return { kind: 'custom', host };
      return RESERVED_SLUGS.has(sub) || !SLUG_RE.test(sub) ? { kind: 'root' } : { kind: 'subdomain', slug: sub };
    }
  }
  return { kind: 'custom', host };
}

/** Domaine saisi par l'atelier → nom d'hôte propre (`https://www.Exemple.fr/` → `www.exemple.fr`), ou null. */
export function normalizeHostname(raw: string): string | null {
  let h = raw.trim().toLowerCase();
  h = h.replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  if (h.length > 253 || !h.includes('.')) return null;
  const labels = h.split('.');
  if (labels.some((l) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) return null;
  if (/^\d+$/.test(labels[labels.length - 1]!)) return null; // adresse IP
  return h;
}

/** Domaine nu (`exemple.fr`, `exemple.co.uk` approché) : CNAME impossible chez la plupart des registrars. */
export function isApexDomain(host: string): boolean {
  const parts = host.split('.');
  if (parts.length <= 2) return true;
  // Suffixes à deux niveaux courants
  const two = parts.slice(-2).join('.');
  return parts.length === 3 && /^(co|com|org|net|gouv|asso)\.[a-z]{2}$/.test(two);
}
