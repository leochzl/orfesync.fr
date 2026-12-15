'use client';
import { create } from 'zustand';
import { ForeignDataError, syncOnce, unusedPhotos, type SyncBackend } from '@orfesync/sync';
import { TABLE_NAMES, type LocalStore } from '@orfesync/db-local';
import { useData } from '../data';
import { isDemo } from '../demo/mode';

/**
 * Démonstration : jamais de synchro ni de ménage. On regarde le drapeau ET la base réellement ouverte : le drapeau
 * est partagé entre onglets, un onglet resté sur la base d'exemple ne doit jamais la pousser vers la vraie sauvegarde
 * (ni y retirer des photos qu'elle ne connaît pas).
 */
const demoActive = () => isDemo() || !!useData.getState().accountId?.startsWith('demo_');
import { getDeviceMeta, setDeviceMeta } from '../device-meta';
import { cloudBackend, CloudError } from './cloud';
import { driveBackend, driveStatus } from './drive';
import { onedriveBackend, onedriveStatus } from './onedrive';
import { nextcloudBackend, nextcloudStatus } from './nextcloud';
import { syncPhotoFolder } from './photo-folder';
import { isRemote, PROVIDER_LABEL, RemoteError, type RemoteProvider, type RemoteStatus } from './remote';

/**
 * Où vivent les données (docs/2_ARCHITECTURE.md §5) :
 *  - 'cloud' (défaut) : Cloud OrfèSync (R2)
 *  - 'drive' | 'onedrive' | 'nextcloud' : stockage en ligne de l'atelier
 *  - 'local' : rien ne sort de l'appareil, export manuel
 */
export type SyncMode = 'cloud' | RemoteProvider | 'local';
export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'needs-remote' | 'foreign';

export const MODE_LABEL: Record<SyncMode, string> = { cloud: 'Cloud OrfèSync', local: 'Sur cet appareil', ...PROVIDER_LABEL };

const REMOTE: Record<RemoteProvider, { backend: SyncBackend; status: () => Promise<RemoteStatus> }> = {
  drive: { backend: driveBackend, status: driveStatus },
  onedrive: { backend: onedriveBackend, status: onedriveStatus },
  nextcloud: { backend: nextcloudBackend, status: nextcloudStatus },
};
export const remoteStatus = (p: RemoteProvider) => REMOTE[p].status();
export function backendFor(mode: SyncMode): SyncBackend | null {
  if (mode === 'cloud') return cloudBackend;
  if (isRemote(mode)) return REMOTE[mode].backend;
  return null;
}

interface Sync {
  ready: boolean;
  mode: SyncMode;
  state: SyncState;
  lastSyncAt?: string;
  lastExportAt?: string;
  error?: string;
  conflicts: string[];
  clearConflicts: () => void;
  init: () => Promise<void>;
  setMode: (m: SyncMode) => Promise<void>;
  syncNow: () => Promise<void>;
  markExported: () => void;
  start: () => () => void;
}

let running: Promise<void> | null = null;
let lastBeat = 0;

/** Signal de vie (au plus toutes les 30 min) : dates et état, rien d'autre. */
function heartbeat(s: Pick<Sync, 'mode' | 'state' | 'lastSyncAt' | 'lastExportAt'>) {
  if (demoActive() || Date.now() - lastBeat < 30 * 60_000 || !navigator.onLine) return;
  lastBeat = Date.now();
  const ua = navigator.userAgent;
  const label = `${/Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur'} · ${/iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Autre'}`;
  void fetch('/api/heartbeat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceId: useData.getState().deviceId, label, mode: s.mode, state: s.state, lastSyncAt: s.lastSyncAt, lastExportAt: s.lastExportAt }) }).catch(() => {});
}

export const useSync = create<Sync>((set, get) => ({
  ready: false,
  mode: 'cloud',
  state: 'idle',
  conflicts: [],

  init: async () => {
    const mode = ((await getDeviceMeta<SyncMode>('syncMode')) ?? 'cloud') as SyncMode;
    set({
      ready: true,
      mode,
      lastSyncAt: await getDeviceMeta<string>('lastSyncAt'),
      lastExportAt: await getDeviceMeta<string>('lastExportAt'),
      conflicts: (await getDeviceMeta<string[]>('conflicts')) ?? [],
    });
  },

  clearConflicts: () => {
    set({ conflicts: [] });
    void setDeviceMeta('conflicts', []);
  },

  setMode: async (m) => {
    if (demoActive()) throw new Error('Indisponible en mode démonstration.');
    await setDeviceMeta('syncMode', m);
    set({ mode: m, state: 'idle', error: undefined });
    if (running) await running.catch(() => {});
    await get().syncNow();
  },

  markExported: () => {
    const at = new Date().toISOString();
    void setDeviceMeta('lastExportAt', at);
    set({ lastExportAt: at });
  },

  syncNow: async () => {
    if (running) return running;
    sweepPhotos();
    running = (async () => {
      const { store, deviceId, accountId } = useData.getState();
      const { mode } = get();
      const backend = backendFor(mode);
      if (!store || !accountId || !backend || demoActive()) return;
      if (!navigator.onLine) return set({ state: 'offline' });
      set({ state: 'syncing', error: undefined });
      try {
        const r = await syncOnce({
          store,
          backend,
          backendKey: mode,
          deviceId,
          accountId,
          meta: { get: (k) => store.getMeta(k), set: (k, v) => store.setMeta(k, v) },
        });
        const at = new Date().toISOString();
        await setDeviceMeta('lastSyncAt', at);
        const conflicts = [...new Set([...get().conflicts, ...r.conflicts, ...r.unreadable.map((n) => `Fichier « ${n} » illisible : ignoré`)])];
        if (conflicts.length !== get().conflicts.length) await setDeviceMeta('conflicts', conflicts);
        set({ state: 'idle', lastSyncAt: at, conflicts });
        // dossier « Photos » lisible (option de l'atelier) : en arrière-plan, sans bloquer la synchro
        if (isRemote(mode)) void syncPhotoFolder(store, mode);
      } catch (e) {
        if (e instanceof ForeignDataError) return set({ state: 'foreign', error: e.message });
        if (e instanceof RemoteError && (e.code === 'not-connected' || e.code === 'revoked')) return set({ state: 'needs-remote', error: e.code === 'revoked' ? e.message : undefined });
        if (e instanceof CloudError && e.status === 503) return set({ state: 'error', error: e.message });
        set({ state: navigator.onLine ? 'error' : 'offline', error: (e as Error).message });
      }
    })().finally(() => {
      running = null;
      heartbeat(get());
    });
    return running;
  },

  start: () => {
    const store = useData.getState().store;
    if (!store) return () => {};
    void get().init().then(() => get().syncNow());
    let t: ReturnType<typeof setTimeout> | undefined;
    const off = store.onLocalChange(() => {
      clearTimeout(t);
      t = setTimeout(() => void get().syncNow(), 15_000);
    });
    const onVis = () => {
      if (document.visibilityState === 'visible') void get().syncNow();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onVis);
    const iv = setInterval(() => void get().syncNow(), 2 * 60_000);
    return () => {
      off();
      clearTimeout(t);
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onVis);
    };
  },
}));

/**
 * Ménage de la base : photos que plus rien n'utilise (retirées d'une fiche, fiche supprimée depuis plus d'un jour,
 * formulaire abandonné) marquées supprimées, leur contenu effacé ; leur fichier quitte la sauvegarde 30 jours après
 * (`syncOnce`). Au plus une fois par heure.
 */
let lastSweep = 0;
function sweepPhotos() {
  const { store } = useData.getState();
  if (!store || demoActive() || store.isReadOnly() || Date.now() - lastSweep < 3600_000) return;
  lastSweep = Date.now();
  void sweep(store).catch(() => {});
}
async function sweep(store: LocalStore) {
  const tables = Object.fromEntries(TABLE_NAMES.map((t) => [t, store.allWithDeleted(t)]));
  const ids = unusedPhotos(tables);
  for (const id of ids) await store.remove('blobs', id);
}
