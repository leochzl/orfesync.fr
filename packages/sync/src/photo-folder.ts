/**
 * Dossier « Photos » lisible dans le stockage en ligne de l'atelier (docs/2_ARCHITECTURE.md §5.3).
 *
 * En plus des fichiers de synchro, l'atelier peut demander une copie rangée de ses photos :
 *   Photos/{Modèle}/{modele}-1.jpg          photos du modèle (la première = principale)
 *   Photos/{Modèle}/{REF}-1.jpg             photos des pièces de ce modèle
 *   Photos/Pièces sans modèle/{REF}-1.jpg   pièces sans modèle
 * Seules les photos de modèles et de pièces y vont : jamais les pièces d'identité, signatures ni photos d'achats.
 *
 * Fonctions pures. `planPhotoFolder` calcule le contenu voulu ; l'index (`Photos/.orfesync-photos.json`) garde ce
 * qu'OrfèSync a posé, quel que soit l'appareil : fichiers (chemin → id de la photo) et dossiers (nom → id du modèle).
 * Un modèle renommé → son dossier est renommé (`folderRenames`, ce qu'on y a ajouté à la main suit) ; puis
 * `diffPhotoFolder` donne les fichiers à envoyer, à retirer, et les dossiers vidés à supprimer s'ils sont vides.
 */

export const PHOTO_ROOT = 'Photos';
export const PHOTO_INDEX = '.orfesync-photos.json';
export const NO_MODEL_FOLDER = 'Pièces sans modèle';

type Live = { id: string; deletedAt?: string };
export type PhotoModel = Live & { name: string; refPrefix?: string; photoBlobIds: string[] };
export type PhotoPiece = Live & { ref: string; modelId?: string; photoBlobIds: string[] };
export type PhotoBlob = Live & { mime: string; data?: string };

/** `files` : chemin relatif au dossier Photos (« Lune/lune-1.jpg ») → id de la photo. `folders` : dossier de modèle → id du modèle. */
export type PhotoIndex = { files: Record<string, string>; folders: Record<string, string> };
export const emptyPhotoIndex = (): PhotoIndex => ({ files: {}, folders: {} });

/** Nom de dossier ou de fichier accepté partout (Google Drive, OneDrive, Nextcloud, Windows). */
export function safeName(s: string): string {
  const x = s.replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 100);
  return x || 'Sans nom';
}

/** « Bague Lune » → « bague-lune » (noms de fichiers). */
export function fileSlug(s: string): string {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'photo';
}

export function photoExt(mime: string): string {
  return mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : mime === 'image/heic' ? 'heic' : 'jpg';
}

const folderOfPath = (p: string) => p.slice(0, p.indexOf('/'));

export function planPhotoFolder(input: { models: PhotoModel[]; pieces: PhotoPiece[]; blobs: { get(id: string): PhotoBlob | undefined } }): PhotoIndex {
  const files: Record<string, string> = {};
  const models = input.models.filter((m) => !m.deletedAt).sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
  // Un dossier par modèle ; deux modèles du même nom sont départagés par leur préfixe, à défaut par un numéro.
  const folderOf = new Map<string, string>();
  const used = new Set<string>([NO_MODEL_FOLDER.toLowerCase()]);
  for (const m of models) {
    let f = safeName(m.name);
    if (used.has(f.toLowerCase()) && m.refPrefix) f = safeName(`${m.name} (${m.refPrefix})`);
    for (let n = 2; used.has(f.toLowerCase()); n++) f = safeName(`${m.name} (${n})`);
    used.add(f.toLowerCase());
    folderOf.set(m.id, f);
  }
  const add = (folder: string, base: string, ids: string[]) => {
    let n = 0;
    for (const id of ids) {
      const b = input.blobs.get(id);
      if (!b || b.deletedAt || !b.mime.startsWith('image/')) continue;
      files[`${folder}/${base}-${++n}.${photoExt(b.mime)}`] = id;
    }
  };
  for (const m of models) add(folderOf.get(m.id)!, fileSlug(m.name), m.photoBlobIds);
  const pieces = input.pieces.filter((p) => !p.deletedAt && p.photoBlobIds.length).sort((a, b) => a.ref.localeCompare(b.ref));
  for (const p of pieces) add((p.modelId && folderOf.get(p.modelId)) || NO_MODEL_FOLDER, safeName(p.ref), p.photoBlobIds);
  // Seuls les dossiers qui contiennent au moins une photo existent.
  const present = new Set(Object.keys(files).map(folderOfPath));
  const folders: Record<string, string> = {};
  for (const [modelId, f] of folderOf) if (present.has(f)) folders[f] = modelId;
  return { files, folders };
}

/**
 * Dossiers à renommer : le dossier d'un modèle a changé de nom (modèle renommé, ou départage changé),
 * le nouveau nom n'est pas déjà pris, et l'ancien n'est pas repris par un autre modèle.
 */
export function folderRenames(want: PhotoIndex, have: PhotoIndex): { from: string; to: string }[] {
  const haveByModel = new Map(Object.entries(have.folders).map(([f, m]) => [m, f]));
  const haveFolders = new Set([...Object.keys(have.folders), ...Object.keys(have.files).map(folderOfPath)].map((f) => f.toLowerCase()));
  const out: { from: string; to: string }[] = [];
  for (const [to, modelId] of Object.entries(want.folders)) {
    const from = haveByModel.get(modelId);
    if (!from || from === to || haveFolders.has(to.toLowerCase()) || from in want.folders) continue;
    out.push({ from, to });
  }
  return out;
}

/** L'index après le renommage d'un dossier (chemins et nom du dossier). */
export function renameInIndex(have: PhotoIndex, from: string, to: string): PhotoIndex {
  const files = Object.fromEntries(Object.entries(have.files).map(([p, id]) => [folderOfPath(p) === from ? `${to}${p.slice(from.length)}` : p, id]));
  const folders = Object.fromEntries(Object.entries(have.folders).map(([f, m]) => [f === from ? to : f, m]));
  return { files, folders };
}

/**
 * Fichiers à envoyer (nouveau chemin, ou photo changée sous le même nom), à retirer (posés par OrfèSync, plus voulus),
 * et dossiers vidés par ce passage (à supprimer seulement s'ils sont vraiment vides).
 */
export function diffPhotoFolder(want: PhotoIndex, have: PhotoIndex): { upload: { path: string; blobId: string }[]; remove: string[]; emptied: string[] } {
  const upload = Object.entries(want.files).filter(([p, id]) => have.files[p] !== id).map(([path, blobId]) => ({ path, blobId }));
  const remove = Object.keys(have.files).filter((p) => !(p in want.files));
  const wanted = new Set(Object.keys(want.files).map(folderOfPath));
  const emptied = [...new Set([...Object.keys(have.folders), ...remove.map(folderOfPath)])].filter((f) => !wanted.has(f)).sort();
  return { upload, remove, emptied };
}

/** Empreinte courte du contenu voulu : évite de relire l'index distant quand rien n'a changé. */
export function photoPlanPrint(want: PhotoIndex): string {
  let h = 2166136261;
  const parts = [...Object.keys(want.files).sort().map((k) => `${k}=${want.files[k]};`), ...Object.keys(want.folders).sort().map((k) => `${k}>${want.folders[k]};`)];
  for (const s of parts) for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `${Object.keys(want.files).length}:${(h >>> 0).toString(36)}`;
}

const strings = (o: unknown): Record<string, string> =>
  o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};

/** Lit l'index distant ; illisible ou absent → vide (tout sera renvoyé, sans doublon puisque les noms sont stables). */
export function parsePhotoIndex(text: string | null): PhotoIndex {
  if (!text) return emptyPhotoIndex();
  try {
    const j = JSON.parse(text) as { v?: number; files?: unknown; folders?: unknown };
    if (j && typeof j === 'object' && j.v === 2) return { files: strings(j.files), folders: strings(j.folders) };
    return { files: strings(j), folders: {} }; // première version : chemins seuls
  } catch {
    return emptyPhotoIndex();
  }
}

export const serializePhotoIndex = (i: PhotoIndex) => JSON.stringify({ v: 2, folders: i.folders, files: i.files }, null, 1);
