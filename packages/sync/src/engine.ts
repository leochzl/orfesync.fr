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
}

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

  const hlc = store.maxHlc();
  if (hlc && hlc > written) {
    const bytes = await pack(store.exportSnapshot(), { accountId, deviceId, hlc, createdAt: now.toISOString() });
    await backend.write(deviceFile(deviceId), bytes, 'application/octet-stream');
    await backend.write(historyFile(day(now), deviceId), bytes, 'application/octet-stream');
    await meta.set(writtenKey, hlc);
    result.pushed = true;
  }

  const limit = day(new Date(now.getTime() - HISTORY_DAYS * 864e5));
  for (const f of files) {
    const m = HISTORY_RE.exec(f.name);
    if (m && m[1]! < limit) await backend.remove(f.name).catch(() => {});
  }
  return result;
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
