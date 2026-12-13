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
export async function savePhoto(store: LocalStore, file: Blob, name?: string, max = 1600): Promise<string> {
  const data = await resizeImage(file, max);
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

/**
 * Logo de l'atelier (PDF, e-mails) : PNG gardé en PNG (transparence), sinon JPEG ; côté max `max` px.
 * Renvoie l'id du blob.
 */
export async function saveLogo(store: LocalStore, file: Blob, max = 600): Promise<string> {
  if (!/^image\/(png|jpe?g)$/i.test(file.type)) throw new Error('Choisissez une image PNG ou JPEG.');
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const png = file.type === 'image/png';
  const data = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
  const rec = await store.insert('blobs', { mime: png ? 'image/png' : 'image/jpeg', name: 'logo', size: Math.round((data.length * 3) / 4), data });
  return rec.id;
}
