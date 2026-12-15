'use client';
/**
 * Dossier « Photos » lisible dans le Drive / OneDrive / Nextcloud de l'atelier (docs/2_ARCHITECTURE.md §5.3).
 * Lancé après une synchro réussie, si l'atelier a coché l'option : envoie les photos nouvelles ou changées,
 * retire celles qui ne sont plus voulues (seulement les fichiers posés par OrfèSync, listés dans l'index).
 * Un modèle renommé → son dossier est renommé (ce qu'on y a ajouté à la main suit) ; un dossier vidé est supprimé
 * s'il ne contient plus rien (Google Drive : mis à la corbeille, l'app ne voyant pas les fichiers ajoutés à la main).
 * Les photos partent telles qu'elles sont en base, directement du navigateur au service : rien ne passe par nos serveurs.
 */
import { create } from 'zustand';
import { WORKSHOP_ID, type LocalStore } from '@orfesync/db-local';
import {
  diffPhotoFolder, folderRenames, parsePhotoIndex, PHOTO_INDEX, PHOTO_ROOT, photoPlanPrint, planPhotoFolder, renameInIndex, serializePhotoIndex, type PhotoIndex,
} from '@orfesync/sync';
import { zipSync } from 'fflate';
import { dataUrlBytes } from '../photo-share';
import { downloadBlob } from '../download';
import { getDeviceMeta, setDeviceMeta } from '../device-meta';
import type { PhotoIO, RemoteProvider } from './remote';
import { drivePhotos } from './drive';
import { onedrivePhotos } from './onedrive';
import { nextcloudPhotos } from './nextcloud';

const IO: Record<RemoteProvider, PhotoIO> = { drive: drivePhotos, onedrive: onedrivePhotos, nextcloud: nextcloudPhotos };

export type PhotoFolderState = { state: 'idle' | 'working' | 'error'; done: number; total: number; count?: number; error?: string; at?: string };
export const usePhotoFolder = create<PhotoFolderState>(() => ({ state: 'idle', done: 0, total: 0 }));

/** Contenu voulu du dossier, d'après la base locale. */
export function photoPlan(store: LocalStore): PhotoIndex {
  return planPhotoFolder({ models: store.all('models'), pieces: store.all('pieces'), blobs: { get: (id) => store.get('blobs', id) } });
}

const split = (rel: string) => [PHOTO_ROOT, ...rel.split('/')];

let running: Promise<void> | null = null;

/** Met le dossier à jour. `force` : relit l'index distant même si rien n'a changé depuis le dernier passage sur cet appareil. */
export function syncPhotoFolder(store: LocalStore, provider: RemoteProvider, force = false): Promise<void> {
  if (running) return running;
  running = (async () => {
    if (!store.get('workshop', WORKSHOP_ID)?.photoFolder) return;
    const want = photoPlan(store);
    const print = `${provider}|${photoPlanPrint(want)}`;
    if (!force && (await getDeviceMeta<string>('photoFolderPrint')) === print) return;
    const io = IO[provider];
    const set = usePhotoFolder.setState;
    try {
      let have = parsePhotoIndex(await io.readText([PHOTO_ROOT, PHOTO_INDEX]));
      let failed = 0;
      // 1. modèles renommés : on renomme leur dossier ; en cas d'échec, les fichiers seront renvoyés sous le nouveau nom
      for (const { from, to } of folderRenames(want, have)) {
        try {
          await io.renameDir([PHOTO_ROOT, from], to);
          have = renameInIndex(have, from, to);
        } catch { /* repli : envoi + retrait ci-dessous */ }
      }
      const { upload, remove, emptied } = diffPhotoFolder(want, have);
      set({ state: 'working', done: 0, total: upload.length + remove.length, error: undefined });
      const files = { ...have.files };
      const current = (): PhotoIndex => {
        const present = new Set(Object.keys(files).map((p) => p.slice(0, p.indexOf('/'))));
        // dossier présent → son modèle actuel (à défaut, celui qu'on lui connaissait)
        const folders: Record<string, string> = {};
        for (const f of present) {
          const m = want.folders[f] ?? have.folders[f];
          if (m) folders[f] = m;
        }
        return { files, folders };
      };
      const saveIndex = () => io.put([PHOTO_ROOT, PHOTO_INDEX], new TextEncoder().encode(serializePhotoIndex(current())), 'application/json');
      // 2. photos nouvelles ou changées (3 à la fois)
      let done = 0;
      let next = 0;
      const worker = async () => {
        while (next < upload.length) {
          const { path, blobId } = upload[next++]!;
          const b = store.get('blobs', blobId);
          try {
            if (!b?.data?.startsWith('data:')) throw new Error('photo absente de cet appareil');
            await io.put(split(path), dataUrlBytes(b.data), b.mime);
            files[path] = blobId;
          } catch {
            failed++;
          }
          set({ done: ++done });
          if (done % 20 === 0) await saveIndex().catch(() => {});
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, upload.length) }, worker));
      // 3. fichiers posés par OrfèSync qui ne sont plus voulus
      for (const path of remove) {
        try {
          await io.remove(split(path));
          delete files[path];
        } catch {
          failed++;
        }
        set({ done: ++done });
      }
      // 4. dossiers vidés : supprimés seulement s'ils sont vraiment vides
      for (const f of emptied) {
        if (Object.keys(files).some((p) => p.startsWith(`${f}/`))) continue;
        await io.removeDirIfEmpty([PHOTO_ROOT, f]).catch(() => {});
      }
      await saveIndex();
      const at = new Date().toISOString();
      if (!failed) await setDeviceMeta('photoFolderPrint', print);
      set({ state: failed ? 'error' : 'idle', count: Object.keys(files).length, at, error: failed ? `${failed} photo${failed > 1 ? 's' : ''} non envoyée${failed > 1 ? 's' : ''} : nouvel essai à la prochaine synchro.` : undefined });
    } catch (e) {
      set({ state: 'error', error: (e as Error).message });
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Option décochée ou service changé : le prochain passage relira tout. */
export const resetPhotoFolder = () => setDeviceMeta('photoFolderPrint', '');

/**
 * Même rangement, en un fichier .zip téléchargé (Cloud OrfèSync, « Sur cet appareil », ou pour une clé USB) :
 * Photos/{Modèle}/… Renvoie le nombre de photos (0 : rien à télécharger).
 */
export function downloadPhotoZip(store: LocalStore): number {
  const entries: Record<string, Uint8Array> = {};
  for (const [path, blobId] of Object.entries(photoPlan(store).files)) {
    const b = store.get('blobs', blobId);
    if (b?.data?.startsWith('data:')) entries[`${PHOTO_ROOT}/${path}`] = dataUrlBytes(b.data);
  }
  const n = Object.keys(entries).length;
  if (n) downloadBlob(`orfesync-photos-${new Date().toISOString().slice(0, 10)}.zip`, new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' }));
  return n;
}
