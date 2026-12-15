'use client';
import type { LocalStore } from '@orfesync/db-local';

/**
 * Photos (docs/2_ARCHITECTURE.md §5.3) : réduites sur l'appareil avant d'être gardées et synchronisées.
 * - côté long 1500 px au plus (assez pour un zoom de fiche produit, la taille que lit Squarespace), jamais agrandies ;
 * - WebP qualité 0,8 (≈ 120-250 ko pour une photo de bijou), JPEG si le navigateur ne sait pas écrire le WebP ;
 * - vignette 320 px pour les listes ;
 * - orientation de l'appareil appliquée, métadonnées (GPS, modèle du téléphone) retirées : rien d'autre que l'image.
 */
export const PHOTO_MAX_SIDE = 1500;
export const THUMB_SIDE = 320;

let webpOk: boolean | undefined;
/** Le navigateur sait-il écrire du WebP depuis un canvas ? (Safari ancien : non → JPEG). */
export function canEncodeWebp(): boolean {
  if (webpOk === undefined) {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 2;
      webpOk = c.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
    } catch {
      webpOk = false;
    }
  }
  return webpOk;
}

/** Décode une image en respectant l'orientation de la photo (iPhone : portrait enregistré « couché » + EXIF). */
async function decode(file: Blob): Promise<{ src: CanvasImageSource; width: number; height: number; close: () => void }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { src: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    // Repli (format que <img> ne lit pas ici) : createImageBitmap applique aussi l'orientation
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    return { src: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
  }
}

/** Réduction par paliers (÷2 tant que possible) : plus net qu'un seul grand saut, surtout sur Safari. */
function draw(src: CanvasImageSource, sw: number, sh: number, w: number, h: number): HTMLCanvasElement {
  let cur: CanvasImageSource = src;
  let cw = sw;
  let ch = sh;
  while (cw / 2 >= w && ch / 2 >= h) {
    const step = document.createElement('canvas');
    step.width = Math.round(cw / 2);
    step.height = Math.round(ch / 2);
    const g = step.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, step.width, step.height);
    cur = step;
    cw = step.width;
    ch = step.height;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; // transparence (PNG) → fond blanc, comme une photo
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, w, h);
  return c;
}

function encode(c: HTMLCanvasElement, quality: number): string {
  return canEncodeWebp() ? c.toDataURL('image/webp', quality) : c.toDataURL('image/jpeg', Math.min(0.85, quality + 0.04));
}

/** Image réduite (côté long `max` px) et vignette, encodées en WebP (ou JPEG). */
export async function optimizePhoto(file: Blob, max = PHOTO_MAX_SIDE, quality = 0.8): Promise<{ data: string; thumb: string; mime: string; width: number; height: number }> {
  const img = await decode(file);
  try {
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k));
    const h = Math.max(1, Math.round(img.height * k));
    const big = draw(img.src, img.width, img.height, w, h);
    const t = Math.min(1, THUMB_SIDE / Math.max(w, h));
    const thumb = draw(big, w, h, Math.max(1, Math.round(w * t)), Math.max(1, Math.round(h * t)));
    const data = encode(big, quality);
    return { data, thumb: encode(thumb, 0.72), mime: data.slice(5, data.indexOf(';')), width: w, height: h };
  } finally {
    img.close();
  }
}

/** Redimensionne une image : côté max `max` px. Renvoie une data URL (WebP, ou JPEG). */
export async function resizeImage(file: Blob, max = PHOTO_MAX_SIDE, quality = 0.8): Promise<string> {
  return (await optimizePhoto(file, max, quality)).data;
}

/** Enregistre une photo dans la table `blobs` (image + vignette). Renvoie l'id. */
export async function savePhoto(store: LocalStore, file: Blob, name?: string, max = PHOTO_MAX_SIDE): Promise<string> {
  const p = await optimizePhoto(file, max);
  const base = name?.replace(/\.[a-z0-9]{2,5}$/i, '');
  const rec = await store.insert('blobs', { mime: p.mime, name: base ? `${base}.${p.mime === 'image/webp' ? 'webp' : 'jpg'}` : undefined, size: Math.round((p.data.length * 3) / 4), data: p.data, thumb: p.thumb });
  return rec.id;
}

/**
 * Image lisible par les PDF (react-pdf ne lit que JPEG et PNG) : une photo WebP est convertie en JPEG à la volée.
 * Rien n'est écrit dans la base.
 */
export async function pdfImage(dataUrl?: string): Promise<string | undefined> {
  if (!dataUrl) return undefined;
  if (/^data:image\/(png|jpe?g);/i.test(dataUrl)) return dataUrl;
  if (!dataUrl.startsWith('data:image/') || typeof document === 'undefined') return undefined;
  try {
    const img = await decode(await (await fetch(dataUrl)).blob());
    try {
      return draw(img.src, img.width, img.height, img.width, img.height).toDataURL('image/jpeg', 0.88);
    } finally {
      img.close();
    }
  } catch {
    return undefined;
  }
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
