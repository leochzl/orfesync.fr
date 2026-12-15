'use client';
/**
 * Photos du modèle reprises de la boutique en ligne (docs/11_ESHOP.md §3) : les images du produit (10 au plus) sont
 * téléchargées par le navigateur (les CDN Squarespace et Shopify l'autorisent), réduite et gardée dans la base
 * locale comme une photo prise dans l'app. Rien ne passe par le serveur ; une image illisible est simplement sautée.
 */
import type { LocalStore } from '@orfesync/db-local';
import { PHOTO_MAX_SIDE, savePhoto } from '../blobs';

const MAX_BYTES = 15 * 1024 * 1024;
/** Côté max gardé : comme une photo prise dans l'app (assez pour la renvoyer vers la boutique). */
const MAX_SIDE = PHOTO_MAX_SIDE;

/** Adresse d'une version réduite quand le CDN sait la fournir (moins à télécharger). */
export function sizedImageUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if (/(^|\.)squarespace-cdn\.com$/i.test(u.hostname)) u.searchParams.set('format', '1500w');
    else if (/(^|\.)shopify\.com$/i.test(u.hostname) || u.pathname.includes('/cdn/shop/')) u.searchParams.set('width', '1500');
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
 * Entrée : nom de modèle normalisé → adresses ; sortie : nom de modèle normalisé → ids des photos, dans l'ordre
 * (une image illisible est sautée, les autres gardent leur rang).
 */
export async function fetchModelPhotos(
  store: LocalStore, urls: Map<string, string[]>, onProgress?: (done: number, total: number) => void,
): Promise<{ photos: Map<string, string[]>; failed: number }> {
  const byUrl = new Map<string, Promise<string | null>>();
  const jobs = [...urls].flatMap(([key, list]) => list.map((url, i) => ({ key, url, i })));
  const got = new Map<string, (string | null)[]>();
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
    while (next < jobs.length) {
      const { key, url, i } = jobs[next++]!;
      const id = await one(url);
      if (!id) failed++;
      const arr = got.get(key) ?? got.set(key, []).get(key)!;
      arr[i] = id;
      onProgress?.(++done, jobs.length);
    }
  };
  onProgress?.(0, jobs.length);
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));
  const photos = new Map<string, string[]>();
  for (const [key, arr] of got) {
    const ids = [...new Set(arr.filter((x): x is string => !!x))];
    if (ids.length) photos.set(key, ids);
  }
  return { photos, failed };
}
