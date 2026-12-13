'use client';
/**
 * Photo du modèle reprise de la boutique en ligne (docs/11_ESHOP.md §2) : la première image du produit est
 * téléchargée par le navigateur (les CDN Squarespace et Shopify l'autorisent), réduite et gardée dans la base
 * locale comme une photo prise dans l'app. Rien ne passe par le serveur ; une image illisible est simplement sautée.
 */
import type { LocalStore } from '@orfesync/db-local';
import { savePhoto } from '../blobs';

const MAX_BYTES = 15 * 1024 * 1024;
/** Côté max gardé : une photo pour reconnaître le modèle, pas une photo de fiche produit. */
const MAX_SIDE = 1000;

/** Adresse d'une version réduite quand le CDN sait la fournir (moins à télécharger). */
export function sizedImageUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if (/(^|\.)squarespace-cdn\.com$/i.test(u.hostname)) u.searchParams.set('format', '1000w');
    else if (/(^|\.)shopify\.com$/i.test(u.hostname) || u.pathname.includes('/cdn/shop/')) u.searchParams.set('width', '1000');
    return u.toString();
  } catch {
    return raw;
  }
}

async function fetchImage(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(sizedImageUrl(url), { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000) });
    if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('image/')) return null;
    const blob = await res.blob();
    return blob.size > 0 && blob.size <= MAX_BYTES ? blob : null;
  } catch {
    return null;
  }
}

/**
 * Télécharge les images (4 à la fois) et les enregistre dans `blobs`.
 * Entrée : nom de modèle normalisé → adresse ; sortie : nom de modèle normalisé → id de la photo.
 */
export async function fetchModelPhotos(
  store: LocalStore, urls: Map<string, string>, onProgress?: (done: number, total: number) => void,
): Promise<{ photos: Map<string, string>; failed: number }> {
  const photos = new Map<string, string>();
  const byUrl = new Map<string, Promise<string | null>>();
  const entries = [...urls];
  let done = 0;
  let failed = 0;
  let next = 0;
  const one = (url: string) => {
    let p = byUrl.get(url);
    if (!p) {
      p = fetchImage(url).then((b) => (b ? savePhoto(store, b, url.split('/').pop()?.split('?')[0]?.slice(0, 120), MAX_SIDE).catch(() => null) : null));
      byUrl.set(url, p);
    }
    return p;
  };
  const worker = async () => {
    while (next < entries.length) {
      const [key, url] = entries[next++]!;
      const id = await one(url);
      if (id) photos.set(key, id);
      else failed++;
      onProgress?.(++done, entries.length);
    }
  };
  onProgress?.(0, entries.length);
  await Promise.all(Array.from({ length: Math.min(4, entries.length) }, worker));
  return { photos, failed };
}
