'use client';
import type { LocalStore } from '@orfesync/db-local';

/** Redimensionne une image (JPEG) : côté max `max` px. Renvoie une data URL. */
export async function resizeImage(file: Blob, max = 1600, quality = 0.82): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.toDataURL('image/jpeg', quality);
}

/** Enregistre une photo dans la table `blobs` (image + vignette). Renvoie l'id. */
export async function savePhoto(store: LocalStore, file: Blob, name?: string): Promise<string> {
  const data = await resizeImage(file);
  const thumb = await resizeImage(file, 240, 0.7);
  const rec = await store.insert('blobs', { mime: 'image/jpeg', name, size: Math.round((data.length * 3) / 4), data, thumb });
  return rec.id;
}

/** Enregistre une image déjà en data URL (signature). */
export async function saveDataUrl(store: LocalStore, dataUrl: string, name?: string): Promise<string> {
  const mime = dataUrl.slice(5, dataUrl.indexOf(';'));
  const rec = await store.insert('blobs', { mime, name, size: Math.round((dataUrl.length * 3) / 4), data: dataUrl });
  return rec.id;
}
