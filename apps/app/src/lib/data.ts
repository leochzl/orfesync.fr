'use client';
import { create } from 'zustand';
import { LocalStore, uuidv7, WORKSHOP_ID, type Workshop } from '@orfesync/db-local';

const DEVICE_KEY = 'ofs-device-id';
const ACCOUNT_KEY = 'ofs-account-id';

export type DataStatus = 'boot' | 'closed' | 'open';

interface DataState {
  status: DataStatus;
  store: LocalStore | null;
  deviceId: string;
  accountId: string | null;
  /** Ouvre la base locale du compte (une base par compte sur l'appareil). */
  open: (accountId: string) => Promise<LocalStore>;
  close: () => void;
  /** Efface la copie locale de cet appareil (les sauvegardes restent). */
  wipe: () => Promise<void>;
}

export function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = uuidv7().replace(/-/g, '').slice(-10);
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

/** Dernier compte ouvert sur cet appareil : permet d'ouvrir la base hors ligne. */
export const lastAccountId = () => (typeof localStorage === 'undefined' ? null : localStorage.getItem(ACCOUNT_KEY));

let opening: Promise<LocalStore> | null = null;

export const useData = create<DataState>((set, get) => ({
  status: 'boot',
  store: null,
  deviceId: '',
  accountId: null,
  open: async (accountId) => {
    const cur = get();
    if (cur.store && cur.accountId === accountId) return cur.store;
    if (opening) return opening;
    opening = (async () => {
      cur.store?.close();
      const deviceId = getDeviceId();
      const store = await LocalStore.open(`orfesync_${accountId}`, deviceId);
      if (!accountId.startsWith('demo_')) localStorage.setItem(ACCOUNT_KEY, accountId);
      try {
        await navigator.storage?.persist?.();
      } catch {}
      set({ status: 'open', store, deviceId, accountId });
      return store;
    })().finally(() => (opening = null));
    return opening;
  },
  close: () => {
    get().store?.close();
    set({ status: 'closed', store: null });
  },
  wipe: async () => {
    const s = get().store;
    if (s) await s.destroy();
    localStorage.removeItem(ACCOUNT_KEY);
    set({ status: 'closed', store: null, accountId: null });
  },
}));

/** Accès direct au store (actions). */
export function db(): LocalStore {
  const s = useData.getState().store;
  if (!s) throw new Error('Base locale fermée');
  return s;
}

export const workshopOf = (s: LocalStore): Workshop | undefined => s.get('workshop', WORKSHOP_ID);
