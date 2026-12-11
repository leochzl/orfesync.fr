'use client';
import { shopifyProductsGrid, squarespaceProductsGrid, type EshopPlatform, type RawTable } from '@orfesync/import';
import { WORKSHOP_ID, type Workshop } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { eshopExportRows } from '@/lib/domain/import';
import { downloadText } from '@/lib/download';

export const PLATFORM_LABEL: Record<EshopPlatform, string> = { squarespace: 'Squarespace', shopify: 'Shopify' };

/** Lit le catalogue public de la boutique (via le serveur de l'app) et mémorise son adresse. */
export async function readEshopCatalog(url: string): Promise<RawTable> {
  const res = await fetch(`/api/eshop/catalog?url=${encodeURIComponent(url)}`);
  const body = (await res.json().catch(() => ({}))) as { table?: RawTable; platform?: EshopPlatform; error?: string };
  if (!res.ok || !body.table) throw new Error(body.error ?? 'Lecture impossible pour le moment.');
  const store = db();
  if (!store.isReadOnly() && body.platform) await store.update('workshop', WORKSHOP_ID, { eshop: { platform: body.platform, url } } as never).catch(() => {});
  return body.table;
}

/** CSV standard (virgule, point décimal, UTF-8) : le format attendu par Squarespace et Shopify. */
const csv = (grid: { headers: string[]; rows: string[][] }) =>
  [grid.headers, ...grid.rows].map((r) => r.map((c) => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');

/** Fichier produits (prix public, pièces disponibles à l'atelier) à importer dans la boutique. Renvoie le nombre de lignes. */
export function exportForEshop(platform: EshopPlatform, opts: { vendor?: string; productPage?: string } = {}): number {
  const rows = eshopExportRows(db());
  if (!rows.length) return 0;
  const grid = platform === 'shopify' ? shopifyProductsGrid(rows, { vendor: opts.vendor }) : squarespaceProductsGrid(rows, { productPage: opts.productPage });
  downloadText(`orfesync-produits-${platform}-${new Date().toLocaleDateString('sv-SE')}.csv`, csv(grid));
  return rows.length;
}

/** Options d'export tirées des réglages : nom de l'atelier (Shopify « Vendor »), page boutique Squarespace. */
export function eshopExportOpts(w: Pick<Workshop, 'nomCommercial' | 'raisonSociale' | 'eshop'>) {
  let productPage: string | undefined;
  try {
    productPage = w.eshop?.url ? new URL(/^https?:/.test(w.eshop.url) ? w.eshop.url : `https://${w.eshop.url}`).pathname.split('/').filter(Boolean)[0] : undefined;
  } catch {}
  return { vendor: w.nomCommercial || w.raisonSociale, productPage };
}
