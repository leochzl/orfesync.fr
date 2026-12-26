'use client';
/**
 * Publication du catalogue du site (docs/17_SITE_BOUTIQUE.md §4.3) : photos copiées sur le stockage public
 * (même stockage et même cache que l'export boutique et le catalogue de dépôt), puis envoi du catalogue.
 */
import type { LocalStore } from '@orfesync/db-local';
import { buildSiteCatalog, siteModels } from '@/lib/domain/site-catalog';
import { groupsOf } from '@/lib/domain/catalog-groups';
import { eshopPhotoIds, publicPhotoUrl } from '@/lib/eshop-photos';
import { siteApi } from '@/lib/site-api';

export interface PublishResult { products: number; photos: number; photosFailed: number; publishedAt: string }

export async function publishSiteCatalog(store: LocalStore, onProgress?: (done: number, total: number) => void): Promise<PublishResult> {
  const jobs = siteModels(store).flatMap((m) => eshopPhotoIds(store, m.id).map((blobId, i) => ({ modelId: m.id, blobId, i })));
  for (const c of groupsOf(store, 'collection')) if (c.rec && c.photoBlobId && !c.hidden) jobs.push({ modelId: c.rec.id, blobId: c.photoBlobId, i: 0 });
  const got = new Map<string, (string | null)[]>();
  let next = 0;
  let done = 0;
  let failed = 0;
  onProgress?.(0, jobs.length);
  const worker = async () => {
    while (next < jobs.length) {
      const { modelId, blobId, i } = jobs[next++]!;
      const url = await publicPhotoUrl(store, blobId).catch(() => null);
      if (!url) failed++;
      (got.get(modelId) ?? got.set(modelId, []).get(modelId)!)[i] = url;
      onProgress?.(++done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker));
  const urls = new Map<string, string[]>();
  for (const [modelId, arr] of got) urls.set(modelId, arr.filter((u): u is string => !!u));
  const catalog = buildSiteCatalog(store, urls);
  const r = await siteApi.publishCatalog(catalog);
  return { products: r.products ?? catalog.products.length, photos: jobs.length - failed, photosFailed: failed, publishedAt: r.publishedAt };
}
