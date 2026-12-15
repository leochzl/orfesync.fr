'use client';
import { zipSync } from 'fflate';
import type { LocalStore } from '@orfesync/db-local';
import { slugify } from '@orfesync/import';
import { downloadBlob } from './download';
import { pdfImage } from './blobs';

/** Data URL → octets (photos de la table `blobs`). */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const ext = (mime: string) => (mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg');

/**
 * Fichiers nommés « {nom}-1.jpg », « {nom}-2.jpg »… dans l'ordre des photos (la première = principale).
 * Convertis en JPEG (gardées en WebP dans l'app) : lisibles partout, Photos, Squarespace, e-mail.
 */
export async function photoFiles(store: LocalStore, blobIds: string[], baseName: string): Promise<File[]> {
  const base = slugify(baseName) || 'photo';
  const out: File[] = [];
  for (const [i, id] of blobIds.entries()) {
    const b = store.get('blobs', id);
    if (!b?.data?.startsWith('data:')) continue;
    const jpeg = b.mime === 'image/png' ? b.data : await pdfImage(b.data);
    if (!jpeg) continue;
    const mime = jpeg.slice(5, jpeg.indexOf(';'));
    out.push(new File([dataUrlBytes(jpeg) as BlobPart], `${base}-${i + 1}.${ext(mime)}`, { type: mime }));
  }
  return out;
}

/**
 * Photos hors de l'app : sur iPhone / iPad, feuille de partage (Enregistrer dans Photos, AirDrop, Squarespace…) ;
 * ailleurs, téléchargement (une photo : le fichier ; plusieurs : un .zip). Renvoie false si rien à partager.
 */
export async function sharePhotos(store: LocalStore, blobIds: string[], baseName: string): Promise<boolean> {
  const files = await photoFiles(store, blobIds, baseName);
  if (!files.length) return false;
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files }) && matchMedia('(pointer: coarse)').matches) {
    try {
      await nav.share({ files, title: baseName });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return true;
    }
  }
  if (files.length === 1) downloadBlob(files[0]!.name, files[0]!);
  else {
    const entries: Record<string, Uint8Array> = {};
    for (const f of files) entries[f.name] = new Uint8Array(await f.arrayBuffer());
    downloadBlob(`${slugify(baseName) || 'photos'}-photos.zip`, new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' }));
  }
  return true;
}
