import { pack, readHeader, unpack, type SnapshotLike } from './format';

/** Un fichier dans la cible de sauvegarde (Cloud OrfèSync, Drive, OneDrive, Nextcloud, mémoire…). */
export interface SyncFile {
  name: string;
  /** ms epoch */
  modified: number;
  size: number;
}

/** Les 4 opérations qu'une cible doit fournir. */
export interface SyncBackend {
  list(): Promise<SyncFile[]>;
  read(name: string): Promise<Uint8Array>;
  write(name: string, data: Uint8Array, mime: string): Promise<void>;
  remove(name: string): Promise<void>;
}

/** Ce que le moteur attend de la base locale (LocalStore le fournit). */
export interface SyncStore {
  exportSnapshot(): SnapshotLike;
  mergeSnapshot(s: never): Promise<{ changed: number; conflicts: string[] }>;
  maxHlc(): string;
  /** Photos (table `blobs`) : lues ici pour ne pas retélécharger ce que l'appareil a déjà. */
  get?(t: 'blobs', id: string): PhotoRow | undefined;
  all?(t: 'blobs'): PhotoRow[];
  /** Pose le contenu d'une photo reçue à part, sans toucher à son horodatage de synchro. */
  fillBlob?(id: string, data: string, thumb?: string): Promise<void>;
}

/** Ce que le moteur lit d'une ligne de `blobs`. */
export interface PhotoRow { id: string; mime?: string; data?: string; thumb?: string; _file?: boolean }

/** Petit stockage clé → valeur propre à l'appareil (repères de synchro). */
export interface SyncMeta {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

export interface WorkshopFile {
  format: 'orfesync';
  version: 1;
  accountId: string;
  createdAt: string;
}

export class ForeignDataError extends Error {
  constructor(public found: WorkshopFile) {
    super('Cet emplacement contient les données d’un autre compte OrfèSync. Rien n’a été modifié.');
    this.name = 'ForeignDataError';
  }
}

export const WORKSHOP_FILE = 'atelier.json';
export const deviceFile = (deviceId: string) => `appareil-${deviceId}.orfe`;
export const historyFile = (day: string, deviceId: string) => `historique-${day}-${deviceId}.orfe`;
/**
 * Photos : un fichier par photo, écrit une fois (une photo ne change jamais de contenu), lu seulement par les appareils
 * qui ne l'ont pas. Le fichier de l'appareil ne garde que la ligne (sans `data` ni `thumb`, marquée `_file`) :
 * il reste petit même avec des centaines de photos (sinon il dépassait la taille maximale d'un envoi).
 */
export const photoFile = (id: string) => `photo-${id}.orfp`;
const PHOTO_RE = /^photo-(.+)\.orfp$/;
/** Délai avant de retirer un fichier ou une photo sans usage. */
export const ORPHAN_AGE_MS = 24 * 3600_000;

/**
 * Photos de la base que plus rien n'utilise (retirées d'une fiche, fiche supprimée, formulaire abandonné).
 * Gardées : photo de moins d'un jour (formulaire en cours), photo citée par une ligne active ou supprimée depuis
 * moins d'un jour (« Annuler » la remet). Toute valeur texte égale à l'id compte comme un usage (`photoBlobIds`,
 * `idPhotoBlobId`, signatures, pièces jointes…), sans liste à tenir à jour. `tables` : lignes supprimées comprises.
 */
export function unusedPhotos(tables: Record<string, readonly unknown[] | undefined>, now = Date.now()): string[] {
  const used = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === 'string') used.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  for (const [t, rows] of Object.entries(tables)) {
    if (t === 'blobs') continue;
    for (const r of rows ?? []) {
      const del = (r as { deletedAt?: string }).deletedAt;
      if (!del || Date.parse(del) > now - ORPHAN_AGE_MS) walk(r);
    }
  }
  return ((tables.blobs ?? []) as { id: string; deletedAt?: string; createdAt?: string }[])
    .filter((b) => !b.deletedAt && !used.has(b.id) && (!b.createdAt || Date.parse(b.createdAt) < now - ORPHAN_AGE_MS))
    .map((b) => b.id);
}
const DEVICE_RE = /^appareil-(.+)\.orfe$/;
const HISTORY_RE = /^historique-(\d{4}-\d{2}-\d{2})-(.+)\.orfe$/;
export const HISTORY_DAYS = 30;

export interface SyncContext {
  store: SyncStore;
  backend: SyncBackend;
  /** Clé propre à la cible (les repères « déjà lu / déjà écrit » sont tenus par cible). */
  backendKey: string;
  meta: SyncMeta;
  deviceId: string;
  accountId: string;
  now?: Date;
}

export interface SyncResult {
  pulled: string[];
  pushed: boolean;
  /** Fichiers photo orphelins retirés de la cible. */
  removedPhotos?: number;
  changed: number;
  conflicts: string[];
  unreadable: string[];
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Une passe de synchronisation :
 *  1. vérifie l'identité de l'emplacement (atelier.json) ;
 *  2. fusionne les fichiers des autres appareils modifiés depuis la dernière lecture ;
 *  3. écrit le fichier de cet appareil (+ copie du jour) si la base locale a avancé ;
 *  4. purge l'historique au-delà de 30 jours.
 * Idempotente : la relancer sans changement ne lit ni n'écrit rien.
 */
export async function syncOnce(ctx: SyncContext): Promise<SyncResult> {
  const { store, backend, meta, deviceId, accountId, backendKey } = ctx;
  const now = ctx.now ?? new Date();
  const files = await backend.list();
  const byName = new Map(files.map((f) => [f.name, f]));

  const wf = byName.get(WORKSHOP_FILE);
  if (wf) {
    const found = JSON.parse(new TextDecoder().decode(await backend.read(WORKSHOP_FILE))) as WorkshopFile;
    if (found.accountId !== accountId) throw new ForeignDataError(found);
  } else {
    const content: WorkshopFile = { format: 'orfesync', version: 1, accountId, createdAt: now.toISOString() };
    await backend.write(WORKSHOP_FILE, new TextEncoder().encode(JSON.stringify(content, null, 2)), 'application/json');
  }

  const seenKey = `sync:seen:${backendKey}`;
  const writtenKey = `sync:written:${backendKey}`;
  const seen = (await meta.get<Record<string, number>>(seenKey)) ?? {};
  const written = (await meta.get<string>(writtenKey)) ?? '';
  const result: SyncResult = { pulled: [], pushed: false, changed: 0, conflicts: [], unreadable: [] };

  for (const f of files) {
    const m = DEVICE_RE.exec(f.name);
    // Rien encore écrit depuis cet appareil (base effacée puis rouverte) : son propre fichier est relu comme les autres.
    if (!m || (m[1] === deviceId && written)) continue;
    if (seen[f.name] !== undefined && seen[f.name]! >= f.modified) continue;
    try {
      const { header, snapshot } = await unpack(await backend.read(f.name));
      if (header.accountId !== accountId) throw new Error('autre compte');
      hydratePhotos(snapshot, store);
      const r = await store.mergeSnapshot(snapshot as never);
      result.changed += r.changed;
      result.conflicts.push(...r.conflicts);
      result.pulled.push(f.name);
      seen[f.name] = f.modified;
    } catch {
      result.unreadable.push(f.name);
    }
  }
  await meta.set(seenKey, seen);
  // photos reçues sans contenu : lues dans leur fichier (absent : reprises à une prochaine synchro)
  if (store.all && store.fillBlob) {
    const holes = store.all('blobs').filter((b) => !b.data && byName.has(photoFile(b.id)));
    await pool(holes, 6, async (b) => {
      try {
        const p = await readPhoto(backend, b.id);
        if (p.data) await store.fillBlob!(b.id, p.data, p.thumb);
      } catch { /* réessayé à la prochaine synchro */ }
    });
  }

  const hlc = store.maxHlc();
  if (hlc && hlc > written) {
    const { slim, photos } = splitPhotos(store.exportSnapshot());
    // d'abord les photos manquantes, puis le fichier qui y renvoie
    await pool(photos.filter((p) => !byName.has(photoFile(p.id))), 4, (p) =>
      backend.write(photoFile(p.id), new TextEncoder().encode(JSON.stringify({ id: p.id, mime: p.mime, data: p.data, thumb: p.thumb })), 'application/octet-stream'));
    const bytes = await pack(slim, { accountId, deviceId, hlc, createdAt: now.toISOString() });
    await backend.write(deviceFile(deviceId), bytes, 'application/octet-stream');
    await backend.write(historyFile(day(now), deviceId), bytes, 'application/octet-stream');
    await meta.set(writtenKey, hlc);
    result.pushed = true;
  }

  // Ménage des fichiers photo : photo inconnue de la base (fichier vieux d'un jour : un autre appareil écrit ses photos
  // juste avant son fichier, on ne coupe pas un envoi en cours) ou supprimée depuis plus de 30 jours (les copies
  // quotidiennes, gardées 30 jours, peuvent encore la citer).
  const keepAfter = new Date(now.getTime() - HISTORY_DAYS * 864e5).toISOString();
  const live = new Set(((store.exportSnapshot().tables as Record<string, (PhotoRow & { deletedAt?: string })[] | undefined>).blobs ?? [])
    .filter((r) => !r.deletedAt || r.deletedAt > keepAfter).map((r) => r.id));
  const stale = files.filter((f) => { const m = PHOTO_RE.exec(f.name); return m && !live.has(m[1]!) && f.modified < now.getTime() - ORPHAN_AGE_MS; });
  await pool(stale, 4, (f) => backend.remove(f.name).catch(() => {}));
  if (stale.length) result.removedPhotos = stale.length;

  const limit = day(new Date(now.getTime() - HISTORY_DAYS * 864e5));
  for (const f of files) {
    const m = HISTORY_RE.exec(f.name);
    if (m && m[1]! < limit) await backend.remove(f.name).catch(() => {});
  }
  return result;
}

/** Sépare le contenu des photos du reste de la base (le reste : copie, rien n'est modifié dans la base). */
export function splitPhotos(snap: SnapshotLike): { slim: SnapshotLike; photos: PhotoRow[] } {
  const rows = ((snap.tables as Record<string, unknown[] | undefined>).blobs ?? []) as PhotoRow[];
  const photos = rows.filter((r) => typeof r.data === 'string' && r.data.length > 0);
  const blobs = rows.map((r) => (r.data ? { ...r, data: '', thumb: undefined, _file: true } : r));
  return { slim: { ...snap, tables: { ...snap.tables, blobs } } as SnapshotLike, photos };
}

async function readPhoto(backend: SyncBackend, id: string): Promise<{ data?: string; thumb?: string }> {
  return JSON.parse(new TextDecoder().decode(await backend.read(photoFile(id)))) as { data?: string; thumb?: string };
}

/**
 * Photos d'un fichier reçu : contenu repris de l'appareil s'il l'a déjà, sinon laissé vide ; les fichiers photo
 * sont lus après la fusion (les données s'affichent tout de suite, les photos arrivent ensuite).
 */
function hydratePhotos(snap: SnapshotLike, store: SyncStore) {
  const rows = ((snap.tables as Record<string, unknown[] | undefined>).blobs ?? []) as PhotoRow[];
  for (const r of rows) {
    if (!r._file) continue;
    delete r._file;
    const local = store.get?.('blobs', r.id);
    r.data = local?.data ?? '';
    if (local?.thumb) r.thumb = local.thumb;
  }
}

/** `fn` sur chaque élément, `n` à la fois. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<unknown>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]!);
  }));
}

/** Copies quotidiennes disponibles pour une restauration, de la plus récente à la plus ancienne. */
export async function listHistory(backend: SyncBackend): Promise<{ name: string; day: string; deviceId: string; size: number }[]> {
  return (await backend.list())
    .map((f) => ({ f, m: HISTORY_RE.exec(f.name) }))
    .filter((x): x is { f: SyncFile; m: RegExpExecArray } => !!x.m)
    .map(({ f, m }) => ({ name: f.name, day: m[1]!, deviceId: m[2]!, size: f.size }))
    .sort((a, b) => b.day.localeCompare(a.day) || a.deviceId.localeCompare(b.deviceId));
}

/** Lit un fichier de sauvegarde (historique ou export manuel) après vérification du compte. */
export async function readBackup(bytes: Uint8Array, accountId?: string) {
  const out = await unpack(bytes);
  if (accountId && out.header.accountId !== accountId) throw new Error('Cette sauvegarde appartient à un autre compte OrfèSync.');
  return out;
}

/** Export manuel « Sur cet appareil ». */
export function exportBackup(store: SyncStore, accountId: string, deviceId: string, now = new Date()) {
  return pack(store.exportSnapshot(), { accountId, deviceId, hlc: store.maxHlc(), createdAt: now.toISOString() });
}

export { readHeader };

/** Cible en mémoire (tests, démonstration). */
export function memoryBackend(clock: () => number = () => Date.now()): SyncBackend & { files: Map<string, { data: Uint8Array; modified: number }> } {
  const files = new Map<string, { data: Uint8Array; modified: number }>();
  return {
    files,
    async list() {
      return [...files].map(([name, f]) => ({ name, modified: f.modified, size: f.data.length }));
    },
    async read(name) {
      const f = files.get(name);
      if (!f) throw new Error(`${name} introuvable`);
      return f.data;
    },
    async write(name, data) {
      files.set(name, { data, modified: clock() });
    },
    async remove(name) {
      files.delete(name);
    },
  };
}

export function memoryMeta(): SyncMeta {
  const m = new Map<string, unknown>();
  return { get: async <T,>(k: string) => m.get(k) as T | undefined, set: async (k, v) => void m.set(k, v) };
}
