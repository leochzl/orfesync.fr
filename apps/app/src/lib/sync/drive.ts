'use client';
/**
 * Sauvegarde / synchronisation via le Google Drive de l'atelier (scope drive.file).
 * Les fichiers (.orfe chiffrés) vont DIRECTEMENT du navigateur à Google ; notre serveur ne fournit
 * qu'un accès temporaire (~1 h) et ne voit jamais le contenu. Disposition des fichiers : cf. remote.ts.
 */
import { makeBackend, oauthAccess, RemoteError, type RemoteFile } from './remote';

export { RemoteError as DriveError } from './remote';

type Access = { accessToken: string; expiresAt: number; folderId: string; email: string | null };
const access = oauthAccess<Access>('drive');
export const driveStatus = access.status;
export const forgetDriveAccess = access.forget;

async function api(path: string, init: RequestInit = {}, upload = false, retried = false): Promise<Response> {
  const a = await access.get();
  const r = await fetch(`https://www.googleapis.com/${upload ? 'upload/' : ''}drive/v3/${path}`, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${a.accessToken}` } });
  if (r.status === 401 && !retried) { access.forget(); return api(path, init, upload, true); }
  if (!r.ok && r.status !== 404) throw new RemoteError('api', `Google Drive : erreur ${r.status}`);
  return r;
}

export const driveBackend = makeBackend({
  async list() {
    const { folderId } = await access.get();
    const out: RemoteFile[] = [];
    let pageToken = '';
    do {
      const q = encodeURIComponent(`'${folderId}' in parents and trashed=false and mimeType != 'application/vnd.google-apps.folder'`);
      const r = await api(`files?q=${q}&fields=nextPageToken,files(id,name,modifiedTime,size)&pageSize=1000${pageToken ? `&pageToken=${pageToken}` : ''}`);
      const j = (await r.json()) as { files: { id: string; name: string; modifiedTime: string; size?: string }[]; nextPageToken?: string };
      out.push(...j.files.map((f) => ({ id: f.id, name: f.name, modified: new Date(f.modifiedTime).getTime(), size: Number(f.size ?? 0) })));
      pageToken = j.nextPageToken ?? '';
    } while (pageToken);
    return out;
  },
  async download(f) {
    return new Uint8Array(await (await api(`files/${f.id}?alt=media`)).arrayBuffer());
  },
  async put(name, data, mime, existing) {
    if (existing) {
      await api(`files/${existing.id}?uploadType=media`, { method: 'PATCH', headers: { 'content-type': mime }, body: new Blob([data], { type: mime }) }, true);
      return;
    }
    const { folderId } = await access.get();
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify({ name, parents: [folderId], appProperties: { orfesync: '1' } })], { type: 'application/json' }));
    form.append('file', new Blob([data], { type: mime }));
    await api('files?uploadType=multipart&fields=id', { method: 'POST', body: form }, true);
  },
  async remove(f) {
    await api(`files/${f.id}`, { method: 'DELETE' });
  },
  async moveToFolder(files, folder) {
    const { folderId } = await access.get();
    const c = await api('files?fields=id', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: folder, mimeType: 'application/vnd.google-apps.folder', parents: [folderId], appProperties: { orfesync: 'archive' } }) });
    if (!c.ok) throw new RemoteError('api', `Google Drive : création du dossier « ${folder} » impossible`);
    const { id } = (await c.json()) as { id: string };
    for (const f of files) {
      const r = await api(`files/${f.id}?addParents=${id}&removeParents=${folderId}&fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{}' });
      if (!r.ok) throw new RemoteError('api', `Google Drive : déplacement de « ${f.name} » impossible`);
    }
  },
});
