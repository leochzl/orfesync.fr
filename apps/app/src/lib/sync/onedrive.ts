'use client';
/**
 * Sauvegarde / synchronisation via le OneDrive de l'atelier (Microsoft Graph, scope Files.ReadWrite.AppFolder).
 * Les fichiers (.orfe chiffrés) vont DIRECTEMENT du navigateur à Microsoft, dans le dossier de l'app
 * (« Applications › OrfèSync » dans OneDrive). Notre serveur ne fournit qu'un accès temporaire (~1 h).
 */
import { makeBackend, oauthAccess, RemoteError, type RemoteFile } from './remote';

type Access = { accessToken: string; expiresAt: number; email: string | null };
const access = oauthAccess<Access>('onedrive');
export const onedriveStatus = access.status;
export const forgetOnedriveAccess = access.forget;

const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';

async function api(url: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const a = await access.get();
  const r = await fetch(url.startsWith('https://') ? url : `${GRAPH}${url}`, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${a.accessToken}` } });
  if (r.status === 401 && !retried) { access.forget(); return api(url, init, true); }
  if (!r.ok && r.status !== 404) throw new RemoteError('api', `OneDrive : erreur ${r.status}`);
  return r;
}

type Item = { id: string; name: string; lastModifiedDateTime: string; size?: number; file?: unknown; '@microsoft.graph.downloadUrl'?: string };

export const onedriveBackend = makeBackend({
  async list() {
    const out: RemoteFile[] = [];
    let next: string | undefined = `${GRAPH}/special/approot/children?$top=999`;
    while (next) {
      const r = await api(next);
      if (r.status === 404) return out;
      const j = (await r.json()) as { value: Item[]; '@odata.nextLink'?: string };
      out.push(...j.value.filter((i) => i.file).map((i) => ({ id: i.id, name: i.name, modified: new Date(i.lastModifiedDateTime).getTime(), size: i.size ?? 0 })));
      next = j['@odata.nextLink'];
    }
    return out;
  },
  async download(f) {
    // lien de téléchargement pré-signé (évite la redirection /content, mal gérée en CORS)
    const meta = (await (await api(`/items/${f.id}?select=id,@microsoft.graph.downloadUrl`)).json()) as Item;
    const url = meta['@microsoft.graph.downloadUrl'];
    if (!url) throw new RemoteError('api', 'OneDrive : fichier introuvable');
    const r = await fetch(url);
    if (!r.ok) throw new RemoteError('api', `OneDrive : erreur ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  },
  async put(name, data, mime) {
    // envoi simple (jusqu'à 250 Mo) : crée ou remplace le fichier du même nom
    await api(`/special/approot:/${encodeURIComponent(name)}:/content`, { method: 'PUT', headers: { 'content-type': mime }, body: new Blob([data], { type: mime }) });
  },
  async remove(f) {
    await api(`/items/${f.id}`, { method: 'DELETE' });
  },
  async moveToFolder(files, folder) {
    const c = await api('/special/approot/children', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: folder, folder: {}, '@microsoft.graph.conflictBehavior': 'rename' }) });
    if (!c.ok) throw new RemoteError('api', `OneDrive : création du dossier « ${folder} » impossible`);
    const { id } = (await c.json()) as { id: string };
    for (const f of files) {
      const r = await api(`/items/${f.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ parentReference: { id } }) });
      if (!r.ok) throw new RemoteError('api', `OneDrive : déplacement de « ${f.name} » impossible`);
    }
  },
});
