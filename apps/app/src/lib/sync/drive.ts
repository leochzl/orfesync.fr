'use client';
/**
 * Sauvegarde / synchronisation via le Google Drive de l'atelier (scope drive.file).
 * Les fichiers (.orfe chiffrés) vont DIRECTEMENT du navigateur à Google ; notre serveur ne fournit
 * qu'un accès temporaire (~1 h) et ne voit jamais le contenu. Disposition des fichiers : cf. remote.ts.
 */
import { makeBackend, oauthAccess, RemoteError, type PhotoIO, type RemoteFile } from './remote';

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

// ---------------------------------------------------------------- dossier Photos (sous-dossiers)
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const lit = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
/** Dossiers déjà trouvés ou créés : « parent/nom » → id (promesse partagée : pas de doublon en envois parallèles). */
const folders = new Map<string, Promise<string | null>>();

async function child(parent: string, name: string, folder: boolean): Promise<string | null> {
  const query = encodeURIComponent(`${lit(parent)} in parents and name = ${lit(name)} and trashed = false and mimeType ${folder ? '=' : '!='} '${FOLDER_MIME}'`);
  const j = (await (await api(`files?q=${query}&fields=files(id)&spaces=drive&pageSize=1`)).json()) as { files?: { id: string }[] };
  return j.files?.[0]?.id ?? null;
}

async function folderOf(segs: string[], create: boolean): Promise<string | null> {
  let parent: string | null = (await access.get()).folderId;
  for (const name of segs) {
    const key = `${parent}/${name}`;
    let p = folders.get(key);
    if (!p) {
      const at: string = parent;
      p = (async () => {
        const found = await child(at, name, true);
        if (found || !create) return found;
        const c = await api('files?fields=id', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [at], appProperties: { orfesync: 'photos' } }) });
        if (!c.ok) throw new RemoteError('api', `Google Drive : création du dossier « ${name} » impossible`);
        return ((await c.json()) as { id: string }).id;
      })();
      folders.set(key, p);
      p.then((id) => { if (!id) folders.delete(key); }, () => folders.delete(key));
    }
    parent = await p;
    if (!parent) return null;
  }
  return parent;
}

export const drivePhotos: PhotoIO = {
  async readText(path) {
    const dir = await folderOf(path.slice(0, -1), false);
    const id = dir && (await child(dir, path.at(-1)!, false));
    if (!id) return null;
    const r = await api(`files/${id}?alt=media`);
    return r.ok ? r.text() : null;
  },
  async put(path, data, mime) {
    for (let attempt = 0; ; attempt++) {
      const dir = (await folderOf(path.slice(0, -1), true))!;
      const name = path.at(-1)!;
      const id = await child(dir, name, false);
      const body = new Blob([data as BlobPart], { type: mime });
      let r: Response;
      if (id) r = await api(`files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'content-type': mime }, body }, true);
      else {
        const form = new FormData();
        form.append('metadata', new Blob([JSON.stringify({ name, parents: [dir], appProperties: { orfesync: 'photos' } })], { type: 'application/json' }));
        form.append('file', body);
        r = await api('files?uploadType=multipart&fields=id', { method: 'POST', body: form }, true);
      }
      if (r.ok) return;
      // dossier supprimé dans Drive entre-temps : on oublie les dossiers connus et on recommence une fois
      if (r.status !== 404 || attempt) throw new RemoteError('api', `Google Drive : envoi de « ${name} » impossible`);
      folders.clear();
    }
  },
  async remove(path) {
    const dir = await folderOf(path.slice(0, -1), false);
    const id = dir && (await child(dir, path.at(-1)!, false));
    if (id) await api(`files/${id}`, { method: 'DELETE' });
  },
  async renameDir(path, to) {
    const parent = await folderOf(path.slice(0, -1), false);
    const id = parent && (await child(parent, path.at(-1)!, true));
    if (!parent || !id) throw new RemoteError('api', 'Google Drive : dossier à renommer introuvable');
    if (await child(parent, to, true)) throw new RemoteError('api', `Google Drive : « ${to} » existe déjà`);
    const r = await api(`files/${id}?fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: to }) });
    folders.clear();
    if (!r.ok) throw new RemoteError('api', `Google Drive : renommage de « ${path.at(-1)} » impossible`);
  },
  async removeDirIfEmpty(path) {
    const id = await folderOf(path, false);
    if (!id) return;
    // Avec drive.file, l'app ne voit que ses fichiers : une photo ajoutée à la main lui est invisible.
    // Le dossier part donc à la corbeille (récupérable 30 jours), jamais supprimé définitivement.
    const j = (await (await api(`files?q=${encodeURIComponent(`${lit(id)} in parents and trashed = false`)}&fields=files(id)&pageSize=1`)).json()) as { files?: unknown[] };
    if (j.files?.length) return;
    await api(`files/${id}?fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
    folders.clear();
  },
};
