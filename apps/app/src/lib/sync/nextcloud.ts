'use client';
/**
 * Sauvegarde / synchronisation via le Nextcloud de l'atelier (hébergeur de son choix).
 *
 * Connexion « facile » = Login Flow v2 de Nextcloud : l'utilisatrice saisit l'adresse de son Nextcloud,
 * se connecte sur la page de SON hébergeur, et Nextcloud délivre un mot de passe d'application dédié
 * (révocable dans Nextcloud › Paramètres › Sécurité). Aucune configuration côté OrfèSync.
 *
 * Le mot de passe d'application est conservé SUR L'APPAREIL (pas sur nos serveurs). Les requêtes passent
 * par /api/nextcloud car Nextcloud n'autorise pas les appels directs depuis une page web (CORS) :
 * le relais ne stocke rien, et les fichiers sont déjà chiffrés.
 */
import { getDeviceMeta, setDeviceMeta, deleteDeviceMeta } from '@/lib/device-meta';
import { makeBackend, RemoteError, type PhotoIO, type RemoteFile, type RemoteStatus } from './remote';

export type NextcloudCreds = { server: string; loginName: string; appPassword: string };
const KEY = 'nextcloud';
const FOLDER = 'OrfèSync';

export const nextcloudCreds = () => getDeviceMeta<NextcloudCreds>(KEY);
export async function nextcloudStatus(): Promise<RemoteStatus> {
  const c = await nextcloudCreds();
  if (c) void rememberLink(c);
  return { configured: true, connected: !!c, email: c ? nextcloudLabel(c) : null };
}
export const nextcloudLabel = (c: Pick<NextcloudCreds, 'server' | 'loginName'>) => `${c.loginName} · ${new URL(c.server).host}`;

// ---------------------------------------------------------------- repère lié au compte (nouvel appareil)
/**
 * Le serveur garde l'adresse du Nextcloud et l'identifiant (JAMAIS le mot de passe) : sur un nouvel appareil,
 * on peut alors proposer « Votre sauvegarde est sur cloud.exemple.fr : reconnectez-vous » au lieu de tout chercher.
 */
export type NextcloudLink = { server: string; loginName: string };
let remembered = '';
/** Enregistre le repère (une fois par session et par serveur ; aussi pour les comptes connectés avant cette fonction). */
async function rememberLink(c: NextcloudLink) {
  const k = `${c.server}|${c.loginName}`;
  if (remembered === k) return;
  remembered = k;
  await fetch('/api/nextcloud/link', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ server: c.server, loginName: c.loginName }) }).catch(() => {});
}
/** Repère connu du serveur pour ce compte, ou null (aucun, hors ligne, serveur indisponible). */
export async function nextcloudLink(): Promise<NextcloudLink | null> {
  try {
    const r = await fetch('/api/nextcloud/link', { cache: 'no-store' });
    if (!r.ok) return null;
    return ((await r.json()) as { link: NextcloudLink | null }).link;
  } catch { return null; }
}

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

/** Appel relayé. `auth` absent = requête anonyme (Login Flow). */
async function relay(url: string, method: string, opts: { creds?: NextcloudCreds; body?: BodyInit; contentType?: string; depth?: '0' | '1'; destination?: string } = {}) {
  const headers: Record<string, string> = { 'x-nc-url': url, 'x-nc-method': method };
  if (opts.destination) headers['x-nc-destination'] = opts.destination;
  if (opts.creds) headers['x-nc-auth'] = `Basic ${b64(`${opts.creds.loginName}:${opts.creds.appPassword}`)}`;
  if (opts.contentType) headers['content-type'] = opts.contentType;
  if (opts.depth) headers.depth = opts.depth;
  let r: Response;
  try {
    r = await fetch('/api/nextcloud', { method: 'POST', headers, body: opts.body });
  } catch {
    throw new RemoteError('unavailable', 'Nextcloud injoignable. Vérifiez votre connexion.');
  }
  if (r.status === 400 && (await r.clone().json().catch(() => null))?.error === 'forbidden-target') throw new RemoteError('api', 'Adresse Nextcloud non valide (HTTPS obligatoire).');
  if (r.status === 502) throw new RemoteError('unavailable', 'Le serveur Nextcloud ne répond pas.');
  return r;
}

/** « cloud.exemple.fr », « https://cloud.exemple.fr/index.php/apps/files » → « https://cloud.exemple.fr » */
export function normalizeServer(input: string) {
  let s = input.trim();
  if (!s) throw new Error('Saisissez l’adresse de votre Nextcloud.');
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  const u = new URL(s);
  const path = u.pathname.replace(/\/(index\.php|remote\.php|apps|login|ocs)(\/.*)?$/i, '').replace(/\/+$/, '');
  return `${u.protocol}//${u.host}${path}`;
}

// ---------------------------------------------------------------- Login Flow v2
export type LoginFlow = { loginUrl: string; poll: { token: string; endpoint: string } };

export async function startLoginFlow(serverInput: string): Promise<LoginFlow> {
  const server = normalizeServer(serverInput);
  const r = await relay(`${server}/index.php/login/v2`, 'POST');
  if (!r.ok) throw new RemoteError('api', r.status === 404 ? 'Aucun Nextcloud trouvé à cette adresse.' : `Nextcloud : erreur ${r.status}`);
  const j = (await r.json().catch(() => null)) as { poll?: { token: string; endpoint: string }; login?: string } | null;
  if (!j?.poll || !j.login) throw new RemoteError('api', 'Aucun Nextcloud trouvé à cette adresse.');
  return { loginUrl: j.login, poll: j.poll };
}

/** Interroge Nextcloud jusqu'à ce que l'utilisatrice ait accordé l'accès (20 min max). */
export async function pollLoginFlow(flow: LoginFlow, signal: AbortSignal): Promise<NextcloudCreds> {
  const until = Date.now() + 20 * 60_000;
  while (!signal.aborted && Date.now() < until) {
    const r = await relay(flow.poll.endpoint, 'POST', { body: new URLSearchParams({ token: flow.poll.token }).toString(), contentType: 'application/x-www-form-urlencoded' }).catch(() => null);
    if (r?.ok) {
      const j = (await r.json()) as { server: string; loginName: string; appPassword: string };
      return { server: normalizeServer(j.server), loginName: j.loginName, appPassword: j.appPassword };
    }
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  throw new RemoteError('api', signal.aborted ? 'Connexion annulée.' : 'Délai dépassé : recommencez la connexion à Nextcloud.');
}

/** Vérifie l'accès, crée le dossier « OrfèSync » si besoin, puis mémorise la connexion sur cet appareil. */
export async function saveNextcloud(creds: NextcloudCreds) {
  const c = { ...creds, server: normalizeServer(creds.server) };
  const r = await relay(base(c), 'PROPFIND', { creds: c, depth: '0' });
  if (r.status === 401) throw new RemoteError('revoked', 'Identifiant ou mot de passe d’application incorrect.');
  if (r.status === 404) {
    const m = await relay(base(c), 'MKCOL', { creds: c });
    if (!m.ok && m.status !== 405) throw new RemoteError('api', `Création du dossier OrfèSync impossible (${m.status}).`);
  } else if (!r.ok) throw new RemoteError('api', `Nextcloud : erreur ${r.status}`);
  await setDeviceMeta(KEY, c);
  await rememberLink(c);
}

/** Déconnexion : révoque le mot de passe d'application chez Nextcloud et l'efface de l'appareil. */
export async function forgetNextcloud() {
  const c = await nextcloudCreds();
  if (c) await relay(`${c.server}/ocs/v2.php/core/apppassword`, 'DELETE', { creds: c }).catch(() => {});
  await deleteDeviceMeta(KEY);
  remembered = '';
  await fetch('/api/nextcloud/link', { method: 'DELETE' }).catch(() => {});
}

// ---------------------------------------------------------------- WebDAV
const base = (c: NextcloudCreds) => `${c.server}/remote.php/dav/files/${encodeURIComponent(c.loginName)}/${FOLDER}/`;

async function creds() {
  const c = await nextcloudCreds();
  if (!c) throw new RemoteError('not-connected');
  return c;
}
async function dav(method: string, name: string, opts: Parameters<typeof relay>[2] = {}) {
  const c = await creds();
  const r = await relay(base(c) + encodeURIComponent(name), method, { ...opts, creds: c });
  if (r.status === 401) throw new RemoteError('revoked', 'L’accès Nextcloud a été retiré. Reconnectez votre compte.');
  if (!r.ok && r.status !== 404 && r.status !== 409) throw new RemoteError('api', `Nextcloud : erreur ${r.status}`);
  return r;
}

const PROPFIND_BODY = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getlastmodified/><d:getcontentlength/><d:resourcetype/></d:prop></d:propfind>';

export const nextcloudBackend = makeBackend({
  async list() {
    const r = await dav('PROPFIND', '', { depth: '1', body: PROPFIND_BODY, contentType: 'application/xml; charset=utf-8' });
    if (r.status === 404) return [];
    const doc = new DOMParser().parseFromString(await r.text(), 'application/xml');
    const out: RemoteFile[] = [];
    for (const resp of Array.from(doc.getElementsByTagNameNS('DAV:', 'response'))) {
      if (resp.getElementsByTagNameNS('DAV:', 'collection').length) continue;
      const href = resp.getElementsByTagNameNS('DAV:', 'href')[0]?.textContent ?? '';
      const name = decodeURIComponent(href.replace(/\/+$/, '').split('/').pop() ?? '');
      if (!name) continue;
      const mod = resp.getElementsByTagNameNS('DAV:', 'getlastmodified')[0]?.textContent;
      const size = resp.getElementsByTagNameNS('DAV:', 'getcontentlength')[0]?.textContent;
      out.push({ id: name, name, modified: mod ? new Date(mod).getTime() : 0, size: Number(size ?? 0) });
    }
    return out;
  },
  async download(f) {
    const r = await dav('GET', f.name);
    if (!r.ok) throw new RemoteError('api', 'Nextcloud : fichier introuvable');
    return new Uint8Array(await r.arrayBuffer());
  },
  async put(name, data, mime) {
    let r = await dav('PUT', name, { body: new Blob([data], { type: mime }), contentType: mime });
    if (r.status === 404 || r.status === 409) {
      // dossier OrfèSync supprimé entre-temps : on le recrée
      await relay(base(await creds()), 'MKCOL', { creds: await creds() });
      r = await dav('PUT', name, { body: new Blob([data], { type: mime }), contentType: mime });
    }
    if (!r.ok) throw new RemoteError('api', `Nextcloud : écriture impossible (${r.status})`);
  },
  async remove(f) {
    await dav('DELETE', f.name);
  },
  async moveToFolder(files, folder) {
    const c = await creds();
    const dest = `${base(c)}${encodeURIComponent(folder)}/`;
    const m = await relay(dest, 'MKCOL', { creds: c });
    if (!m.ok && m.status !== 405) throw new RemoteError('api', `Nextcloud : création du dossier « ${folder} » impossible (${m.status})`);
    for (const f of files) {
      const r = await dav('MOVE', f.name, { destination: dest + encodeURIComponent(f.name) });
      if (!r.ok) throw new RemoteError('api', `Nextcloud : déplacement de « ${f.name} » impossible (${r.status})`);
    }
  },
});

// ---------------------------------------------------------------- dossier Photos (sous-dossiers)
async function davPath(method: string, path: string[], opts: Parameters<typeof relay>[2] = {}) {
  const c = await creds();
  const r = await relay(base(c) + path.map(encodeURIComponent).join('/'), method, { ...opts, creds: c });
  if (r.status === 401) throw new RemoteError('revoked', 'L’accès Nextcloud a été retiré. Reconnectez votre compte.');
  return r;
}

export const nextcloudPhotos: PhotoIO = {
  async readText(path) {
    const r = await davPath('GET', path);
    return r.ok ? r.text() : null;
  },
  async put(path, data, mime) {
    const send = () => davPath('PUT', path, { body: new Blob([data as BlobPart], { type: mime }), contentType: mime });
    let r = await send();
    if (r.status === 404 || r.status === 409) {
      // dossiers manquants : WebDAV ne les crée pas, on les crée un par un (405 = existe déjà)
      for (let i = 0; i < path.length - 1; i++) await davPath('MKCOL', path.slice(0, i + 1));
      r = await send();
    }
    if (!r.ok) throw new RemoteError('api', `Nextcloud : envoi de « ${path.at(-1)} » impossible (${r.status})`);
  },
  async remove(path) {
    await davPath('DELETE', path);
  },
  async renameDir(path, to) {
    const dest = [...path.slice(0, -1), to];
    const exists = await davPath('PROPFIND', dest, { depth: '0', body: PROPFIND_BODY, contentType: 'application/xml; charset=utf-8' });
    if (exists.ok) throw new RemoteError('api', `Nextcloud : « ${to} » existe déjà`);
    const c = await creds();
    const r = await davPath('MOVE', path, { destination: base(c) + dest.map(encodeURIComponent).join('/') });
    if (!r.ok) throw new RemoteError('api', `Nextcloud : renommage de « ${path.at(-1)} » impossible (${r.status})`);
  },
  async removeDirIfEmpty(path) {
    const r = await davPath('PROPFIND', path, { depth: '1', body: PROPFIND_BODY, contentType: 'application/xml; charset=utf-8' });
    if (!r.ok) return;
    const doc = new DOMParser().parseFromString(await r.text(), 'application/xml');
    // la réponse liste le dossier lui-même + chacun de ses éléments
    if (doc.getElementsByTagNameNS('DAV:', 'response').length <= 1) await davPath('DELETE', path);
  },
};
