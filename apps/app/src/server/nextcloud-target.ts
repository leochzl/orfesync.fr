/** Validation des adresses que le relais Nextcloud accepte de joindre (anti-SSRF). Cf. app/api/nextcloud/route.ts */
export const NC_METHODS = new Set(['PROPFIND', 'GET', 'PUT', 'DELETE', 'MKCOL', 'POST', 'MOVE']);
const PATHS = /(\/remote\.php\/dav\/files\/[^?#]+|\/login\/v2(\/poll)?|\/ocs\/v2\.php\/core\/apppassword)$/;

function privateHost(h: string) {
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.startsWith('[')) return true;
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export function nextcloudTarget(raw: string | null, dev: boolean): URL | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' && !(dev && u.protocol === 'http:')) return null;
  if (u.username || u.password || u.search || u.hash) return null;
  if (!dev && privateHost(u.hostname.toLowerCase())) return null;
  if (!PATHS.test(u.pathname)) return null;
  return u;
}


/** Destination d'un MOVE WebDAV : même serveur que la requête, et uniquement dans l'espace de fichiers (pas de login ni d'OCS). */
export function nextcloudDestination(raw: string | null, from: URL, dev: boolean): URL | null {
  const u = nextcloudTarget(raw, dev);
  if (!u || u.origin !== from.origin || !/\/remote\.php\/dav\/files\//.test(u.pathname)) return null;
  return u;
}
