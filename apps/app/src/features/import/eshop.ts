'use client';
import { etsyStockGrid, shopifyProductsGrid, squarespaceProductsGrid, wooProductsGrid, type EshopPlatform, type RawTable } from '@orfesync/import';
import type { Workshop } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { eshopExportRows, markSent, saveEshop } from '@/lib/domain/eshop';
import { downloadText } from '@/lib/download';
import { uploadEshopPhotos, eshopPhotoIds } from '@/lib/eshop-photos';

export const PLATFORM_LABEL: Record<EshopPlatform, string> = { squarespace: 'Squarespace', shopify: 'Shopify', woocommerce: 'WooCommerce', etsy: 'Etsy' };

/** Où cliquer, sur chaque plateforme (textes courts, vérifiés sur l'aide de chaque plateforme en décembre 2026). */
export const PLATFORM_GUIDE: Record<EshopPlatform, { orders: string[]; products: string[]; sendLabel: string; send: string[]; catalog: string[]; readsUrl: boolean }> = {
  squarespace: {
    readsUrl: true,
    catalog: ['Indiquez l’adresse de votre page boutique (ex. https://votre-site.fr/shop) : OrfèSync lit ce que voit un visiteur.', 'Ou : Commerce → Produits → ⋯ → Exporter (CSV), puis importez ce fichier.'],
    orders: ['Commerce → Commandes → Exporter les données → Télécharger CSV.', 'Choisissez la période depuis votre dernier import (les commandes déjà importées sont reconnues de toute façon).'],
    sendLabel: 'Fichier pour Squarespace',
    products: [],
    send: ['Commerce → Produits → ⋯ → Importer → choisissez le fichier.', 'Les produits déjà sur la boutique sont mis à jour (prix, stock) ; les nouveaux arrivent masqués, avec leurs photos : vérifiez le texte, puis rendez-les visibles.', 'Photos d’un produit déjà en ligne : Squarespace ne les reprend pas par fichier. Fiche du modèle → « Toutes » (partager), puis ajoutez-les dans Squarespace.'],
  },
  shopify: {
    readsUrl: true,
    catalog: ['Indiquez l’adresse de votre boutique (ex. https://votre-boutique.myshopify.com) : OrfèSync lit le catalogue public (sans le stock).', 'Ou : Produits → Exporter → « Tous les produits », CSV, puis importez ce fichier.'],
    orders: ['Commandes → Exporter → choisissez la période → CSV pour Excel.'],
    sendLabel: 'Fichier pour Shopify',
    products: [],
    send: ['Produits → Importer → choisissez le fichier, cochez « Remplacer les produits ayant le même identifiant ».', 'Les nouveaux produits arrivent en brouillon. Le stock n’est repris que si la boutique a un seul emplacement.'],
  },
  woocommerce: {
    readsUrl: false,
    catalog: ['WordPress : Produits → Tous les produits → Exporter → « Générer le CSV » (toutes les colonnes, tous les types de produits), puis importez ce fichier.'],
    orders: ['WooCommerce → Statistiques → Commandes → choisissez la période → Télécharger.', 'Un export de commandes « une ligne par article » (avec référence et quantité) est plus précis : OrfèSync le reconnaît aussi d’après ses colonnes.'],
    sendLabel: 'Fichier pour WooCommerce',
    products: [],
    send: ['Produits → Tous les produits → Importer → choisissez le fichier, cochez « Mettre à jour les produits existants ».', 'Seuls le nom, le prix, le stock et les déclinaisons sont envoyés : vos photos, descriptions et catégories restent intactes. Les nouveaux produits arrivent en brouillon.'],
  },
  etsy: {
    readsUrl: false,
    catalog: ['Gérer ma boutique → Paramètres → Options → Télécharger les données → Annonces (CSV), puis importez ce fichier.'],
    orders: ['Gérer ma boutique → Paramètres → Options → Télécharger les données → Commandes → type « Articles commandés » → mois → Télécharger.'],
    sendLabel: 'Quantités à reporter sur Etsy',
    products: [],
    send: ['Etsy n’importe pas de fichier : la liste donne, annonce par annonce, la quantité à indiquer (Gérer ma boutique → Annonces).'],
  },
};

/** Lit le catalogue public de la boutique (via le serveur de l'app) et mémorise son adresse. */
export async function readEshopCatalog(url: string): Promise<RawTable> {
  const res = await fetch(`/api/eshop/catalog?url=${encodeURIComponent(url)}`);
  const body = (await res.json().catch(() => ({}))) as { table?: RawTable; platform?: EshopPlatform; error?: string };
  if (!res.ok || !body.table) throw new Error(body.error ?? 'Lecture impossible pour le moment.');
  if (!db().isReadOnly() && body.platform) await saveEshop(db(), { platform: body.platform, url }).catch(() => {});
  return body.table;
}

/** CSV standard (virgule, point décimal, UTF-8, fins de ligne LF) : le format attendu par Squarespace, Shopify et WooCommerce. */
const csv = (grid: { headers: string[]; rows: string[][] }, sep = ',') =>
  [grid.headers, ...grid.rows].map((r) => r.map((c) => (new RegExp(`["${sep}\\n\\r]`).test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(sep)).join('\n');

/** Options d'export tirées des réglages : nom de l'atelier (Shopify « Vendor »), page boutique Squarespace. */
export function eshopExportOpts(w: Pick<Workshop, 'nomCommercial' | 'raisonSociale' | 'eshop'>) {
  let productPage: string | undefined;
  try {
    productPage = w.eshop?.url ? new URL(/^https?:/.test(w.eshop.url) ? w.eshop.url : `https://${w.eshop.url}`).pathname.split('/').filter(Boolean)[0] : undefined;
  } catch {}
  return { vendor: w.nomCommercial || w.raisonSociale, productPage };
}

/**
 * Fichier produits des modèles mis en ligne (prix public, pièces disponibles à l'atelier), au format de la plateforme.
 * Squarespace : les photos des produits à créer sont copiées en ligne et leurs adresses écrites dans le fichier
 * (`Hosted Image URLs`). Mémorise ce qui a été envoyé.
 */
export async function exportForEshop(
  platform: EshopPlatform, w: Pick<Workshop, 'nomCommercial' | 'raisonSociale' | 'eshop'>,
  opts: { all?: boolean; onPhotos?: (done: number, total: number) => void } = {},
): Promise<{ count: number; photos: number; photosFailed: number }> {
  const store = db();
  const rows = eshopExportRows(store, opts);
  if (!rows.length) return { count: 0, photos: 0, photosFailed: 0 };
  const o = eshopExportOpts(w);
  const date = new Date().toLocaleDateString('sv-SE');
  let photos = 0;
  let photosFailed = 0;
  if (platform === 'squarespace') {
    // Produits sans identifiant Squarespace = créés par le fichier : ce sont eux qui reçoivent les photos
    const toCreate = [...new Set(rows.filter((r) => !rows.some((x) => x.model.id === r.model.id && x.variant.eshop?.platform === 'squarespace')).map((r) => r.model.id))];
    const wanted = new Map<string, string[]>();
    for (const id of toCreate) {
      const ids = eshopPhotoIds(store, id);
      if (ids.length) wanted.set(id, ids);
    }
    if (wanted.size) {
      const got = await uploadEshopPhotos(store, wanted, opts.onPhotos);
      photos = got.uploaded;
      photosFailed = got.failed;
      for (const r of rows) {
        const urls = got.urls.get(r.model.id);
        if (urls?.length) r.model.images = urls;
      }
    }
  }
  if (platform === 'etsy') downloadText(`orfesync-quantites-etsy-${date}.csv`, '\ufeff' + csv(etsyStockGrid(rows), ';'));
  else downloadText(`orfesync-produits-${platform}-${date}.csv`, csv(platform === 'shopify' ? shopifyProductsGrid(rows, { vendor: o.vendor }) : platform === 'woocommerce' ? wooProductsGrid(rows) : squarespaceProductsGrid(rows, { productPage: o.productPage })));
  await markSent(store, rows).catch(() => {});
  return { count: rows.length, photos, photosFailed };
}
