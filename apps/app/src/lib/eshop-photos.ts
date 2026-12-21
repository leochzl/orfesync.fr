'use client';
/**
 * Photos envoyées vers la boutique en ligne (docs/11_ESHOP.md §5) : Squarespace importe les images d'un produit
 * depuis des adresses web publiques (`Hosted Image URLs`). Les photos du modèle sont donc copiées sur le stockage
 * d'OrfèSync (nom = empreinte SHA-256 du JPEG, impossible à deviner) au moment de l'export, et seulement elles.
 */
import type { LocalStore } from '@orfesync/db-local';
import { MAX_MODEL_PHOTOS } from '@orfesync/import';
import { dataUrlBytes } from './photo-share';

const live = <T extends { deletedAt?: string }>(rows: T[]) => rows.filter((r) => !r.deletedAt);

/**
 * Photos à envoyer pour un modèle : les siennes ; à défaut (pièce unique photographiée sur sa fiche), celles de la
 * pièce la plus récente qui en a.
 */
export function eshopPhotoIds(store: LocalStore, modelId: string): string[] {
  const m = store.get('models', modelId);
  if (!m) return [];
  if (m.photoBlobIds.length) return m.photoBlobIds.slice(0, MAX_MODEL_PHOTOS);
  const piece = live(store.all('pieces')).filter((p) => p.modelId === modelId && p.photoBlobIds.length).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return piece?.photoBlobIds.slice(0, MAX_MODEL_PHOTOS) ?? [];
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Ré-encode en JPEG une photo qui ne l'est pas (PNG d'un ancien import…). */
async function asJpeg(dataUrl: string): Promise<Uint8Array> {
  if (dataUrl.startsWith('data:image/jpeg')) return dataUrlBytes(dataUrl);
  const bmp = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return dataUrlBytes(c.toDataURL('image/jpeg', 0.9));
}

/**
 * Envoie une photo ; renvoie son adresse publique (null si impossible : hors ligne, pas connecté, stockage absent).
 * `alpha` : un PNG ou WebP est envoyé tel quel (logo transparent du site) ; sinon tout part en JPEG (boutiques).
 */
async function uploadOne(store: LocalStore, blobId: string, alpha = false): Promise<string | null> {
  const b = store.get('blobs', blobId);
  if (!b?.data?.startsWith('data:image/')) return null;
  try {
    const bytes = alpha && /^data:image\/(png|webp)/.test(b.data) ? dataUrlBytes(b.data) : await asJpeg(b.data);
    const h = await sha256(bytes);
    const res = await fetch(`/api/eshop/photos?h=${h}`, { method: 'PUT', body: bytes as BodyInit, headers: { 'content-type': 'image/jpeg' } });
    if (!res.ok) return null;
    const { url } = (await res.json()) as { url?: string };
    return url ?? null;
  } catch {
    return null;
  }
}

/** Envoie les photos (3 à la fois). Entrée : modèle → ids des photos ; sortie : modèle → adresses publiques, dans l'ordre. */
export async function uploadEshopPhotos(
  store: LocalStore, byModel: Map<string, string[]>, onProgress?: (done: number, total: number) => void,
): Promise<{ urls: Map<string, string[]>; uploaded: number; failed: number }> {
  const jobs = [...byModel].flatMap(([modelId, ids]) => ids.map((id, i) => ({ modelId, id, i })));
  const got = new Map<string, (string | null)[]>();
  const cache = new Map<string, Promise<string | null>>();
  let next = 0;
  let done = 0;
  let failed = 0;
  onProgress?.(0, jobs.length);
  const worker = async () => {
    while (next < jobs.length) {
      const { modelId, id, i } = jobs[next++]!;
      let p = cache.get(id);
      if (!p) cache.set(id, (p = uploadOne(store, id)));
      const url = await p;
      if (!url) failed++;
      (got.get(modelId) ?? got.set(modelId, []).get(modelId)!)[i] = url;
      onProgress?.(++done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker));
  const urls = new Map<string, string[]>();
  for (const [modelId, arr] of got) {
    const list = arr.filter((u): u is string => !!u);
    if (list.length) urls.set(modelId, list);
  }
  return { urls, uploaded: jobs.length - failed, failed };
}

/* ------------------------------------------------------------------ photos publiées (catalogue de dépôt) */

const CACHE_KEY = 'ofs-public-photos';
function readCache(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * Adresse publique d'une photo locale (catalogue de dépôt, logo d'e-mail : docs/15_CATALOGUE_DEPOT.md §3).
 * Même stockage que l'e-shop (empreinte du contenu) ; déjà envoyée → adresse gardée en cache, pas de nouvel envoi.
 */
export async function publicPhotoUrl(store: LocalStore, blobId: string, opts: { alpha?: boolean } = {}): Promise<string | null> {
  const key = opts.alpha ? `${blobId}:a` : blobId;
  const cache = readCache();
  if (cache[key]) return cache[key];
  const url = await uploadOne(store, blobId, opts.alpha);
  if (url) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ ...readCache(), [key]: url }));
    } catch {
      /* stockage plein : on renverra la photo la prochaine fois */
    }
  }
  return url;
}
