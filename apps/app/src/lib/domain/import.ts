/**
 * Import / export des listes (docs/10_IMPORT_EXPORT.md) : écriture d'un import préparé par `@orfesync/import`
 * en un seul lot, annulation, données d'export.
 * Le stock ne s'importe jamais comme une valeur : un « stock de départ » (matière, pièce) devient un mouvement
 * d'inventaire hors stock → atelier ; annuler l'import écrit le contre-mouvement, rien n'est effacé du journal.
 */
import { ENTITIES, fillEmpty, norm, type AnyRecord, type BuildContext, type EshopExportRow, type ExportContext, type ImportTable, type PreparedRow, type PreparedTable } from '@orfesync/import';
import { OUTSIDE, WORKSHOP, materialStock } from '@orfesync/stock';
import type { Client, LocalStore, Model, Piece, TableName, Variant, Workshop } from '@orfesync/db-local';
import { ensureBaseLocations, writeMovements, type NewMovement } from './journal';
import { reverseInBatch } from './materials';
import { PIECE_STATUS_LABEL, movementMetal, pieceRefs, pieceStates, refPrefixFor } from './pieces';
import { paidOf, totalsOf } from './invoices';
import { isAvailable } from './consignments';
import { recordPosSale } from './pos';
import { variantTitle } from './catalog';
import { categoriesOf, categoryName } from './catalog-groups';
import { WORKSHOP_ID } from '@orfesync/db-local';

export type DuplicateMode = 'skip' | 'fill' | 'import';
export interface ImportResult {
  /** Lignes importées (enregistrements de la liste). */
  created: number;
  /** Modèles créés pour accueillir les déclinaisons (catalogue). */
  models: number;
  /** Pièces créées depuis le stock d'un catalogue. */
  pieces?: number;
  updated: number;
  skipped: number;
  invalid: number;
  batchId?: string;
  /** Photos de modèle reprises de la boutique en ligne. */
  photos?: number;
  /** Ventes en ligne : fiches clients créées pour les acheteurs, et fiches existantes retrouvées. */
  clients?: number;
  clientsLinked?: number;
}

/** Table de l'app où s'écrit chaque liste importée. */
export const TARGET: Partial<Record<ImportTable, TableName>> = {
  clients: 'clients', catalog: 'variants', materials: 'materials', pieces: 'pieces', expenses: 'expenses', suppliers: 'counterparties', eshopOrders: 'posSales', orders: 'orders', invoices: 'invoices',
};

const live = <T extends { deletedAt?: string }>(rows: T[]) => rows.filter((r) => !r.deletedAt);
const workshop = (store: LocalStore) => store.get('workshop', WORKSHOP_ID) as Workshop | undefined;

/** Ratio prix pro / prix public des réglages (0,5 par défaut). */
export function proRatio(w?: Pick<Workshop, 'pricing'>): number {
  const p = w?.pricing;
  return p?.coefPublic && p.coefPro ? p.coefPro / p.coefPublic : 0.5;
}

export function buildContext(store: LocalStore): BuildContext {
  const models = new Map<string, string>();
  for (const m of live(store.all('models'))) models.set(norm(m.name), m.id);
  let i = 0;
  return {
    today: new Date().toISOString().slice(0, 10),
    newId: () => `import-${++i}`,
    resolve: (kind, name) => (kind === 'model' ? models.get(norm(name)) : undefined),
    proRatio: proRatio(workshop(store)),
    categories: categoriesOf(store.all('catalogGroups')).map((c) => ({ value: c.key, label: c.name, synonyms: [c.plural] })),
  };
}

/** Clés de doublon des fiches existantes → id (même calcul que pour les lignes importées). */
export function existingKeys(store: LocalStore, entity: ImportTable): Map<string, string> {
  const spec = ENTITIES[entity];
  const out = new Map<string, string>();
  const add = (rec: Record<string, unknown> & { id: string }, meta?: Record<string, unknown>) => {
    const k = spec.dedupeKey?.(rec, meta);
    if (k && !out.has(k)) out.set(k, rec.id);
    for (const a of spec.altKeys?.(rec, meta) ?? []) if (!out.has(a)) out.set(a, rec.id);
  };
  if (entity === 'catalog') {
    const models = new Map(store.all('models').map((m) => [m.id, m]));
    for (const v of live(store.all('variants'))) add(v as never, { model: models.get(v.modelId)?.name });
  } else if (entity === 'eshopOrders') {
    for (const p of live(store.all('posSales'))) for (const k of p.externalKeys ?? []) if (!out.has(k)) out.set(k, p.id);
  } else if (entity === 'suppliers') {
    for (const c of live(store.all('counterparties'))) if (c.kind === 'supplier') add(c as never);
  } else {
    const t = TARGET[entity];
    if (t) for (const r of live(store.all(t) as never[])) add(r);
  }
  return out;
}

const strip = (rec: PreparedRow['record']) => {
  const { id: _drop, ...rest } = rec;
  return rest;
};

/**
 * Écrit les lignes valides d'une liste préparée, en un seul lot (tout ou rien), et journalise l'import
 * (`importBatches`) pour pouvoir l'annuler. Doublons : ignorés, fiche existante complétée (champs vides seulement)
 * ou importés quand même.
 */
/**
 * Catalogue : modèles qui recevront les images de la boutique (adresses lues dans l'export ou le catalogue public) :
 * modèles nouveaux, ou existants sans photo. Clé = nom normalisé du modèle ; valeur = adresses dans l'ordre
 * (la première = photo principale).
 */
export function modelPhotoUrls(store: LocalStore, prepared: PreparedTable): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (prepared.entity !== 'catalog') return out;
  const existing = new Map(live(store.all('models')).map((m) => [norm(m.name), m]));
  for (const r of prepared.rows) {
    const urls = r.meta.imageUrls as string[] | undefined;
    const key = norm(String(r.meta.model ?? ''));
    if (r.errors.length || !urls?.length || !key || out.has(key)) continue;
    if (existing.get(key)?.photoBlobIds.length) continue;
    out.set(key, urls);
  }
  return out;
}

export async function commitImport(store: LocalStore, prepared: PreparedTable, opts: { duplicates: DuplicateMode; source: string; photos?: Map<string, string[]> }): Promise<ImportResult> {
  if (prepared.entity === 'eshopOrders') return commitEshopOrders(store, prepared, opts);
  const { entity } = prepared;
  const res: ImportResult = { created: 0, models: 0, updated: 0, skipped: 0, invalid: 0 };
  const rows = prepared.rows.filter((r) => {
    if (r.errors.length) return (res.invalid++, false);
    if (r.duplicateOf && opts.duplicates === 'skip') return (res.skipped++, false);
    if (r.duplicateOf === 'file' && opts.duplicates === 'fill') return (res.skipped++, false);
    return true;
  });
  if (!rows.length) return res;
  const created: { table: TableName; id: string; hlc: string }[] = [];
  const now = new Date().toISOString();
  await store.batch((b) => {
    const track = <T extends { id: string; hlc: string }>(table: TableName, r: T) => (created.push({ table, id: r.id, hlc: r.hlc }), table === 'models' ? res.models++ : entity === 'catalog' && table === 'pieces' ? (res.pieces = (res.pieces ?? 0) + 1) : res.created++, r);
    const fill = (table: TableName, id: string, rec: Record<string, unknown>) => {
      const cur = store.get(table, id) as Record<string, unknown> | undefined;
      if (!cur) return;
      const patch = fillEmpty(cur, strip(rec as PreparedRow['record']));
      if (Object.keys(patch).length) (b.update(table, id, patch as never), res.updated++);
      else res.skipped++;
    };
    const onlineDone = new Set<string>();
    const markOnline = (id?: string) => {
      const m = id ? store.get('models', id) : undefined;
      if (!m || m.online || onlineDone.has(m.id)) return;
      onlineDone.add(m.id);
      b.update('models', m.id, { online: true });
    };
    const filling = (r: PreparedRow) => opts.duplicates === 'fill' && r.duplicateOf && r.duplicateOf !== 'file';
    const movements: NewMovement[] = [];
    const stockPieces: { model: Model; variant: Variant; n: number }[] = [];
    /** Ce que la boutique affiche (catalogue lu sur la boutique) : point de départ du « à mettre à jour ». */
    const onShop: Record<string, { stock: number; priceCents: number }> = {};
    const shopSnap = (r: PreparedRow, variantId?: string) => { if (r.meta.online && variantId) onShop[variantId] = { stock: Number(r.meta.stock ?? 0), priceCents: Number(r.record.pricePublicCents ?? 0) }; };

    switch (entity) {
      case 'clients':
      case 'expenses':
      case 'suppliers': {
        const table = TARGET[entity]!;
        for (const r of rows) {
          if (filling(r)) fill(table, r.duplicateOf!, r.record);
          else track(table, b.insert(table, strip(r.record) as never));
        }
        break;
      }
      case 'catalog': {
        const models = new Map<string, Model>(live(store.all('models')).map((m) => [norm(m.name), m]));
        const photosOf = (key: string) => (opts.photos?.get(key) ?? []).filter((id) => store.get('blobs', id));
        for (const r of rows) {
          if (r.meta.online && r.duplicateOf && r.duplicateOf !== 'file') { markOnline(store.get('variants', r.duplicateOf)?.modelId); shopSnap(r, r.duplicateOf); }
          if (filling(r)) { fill('variants', r.duplicateOf!, r.record); continue; }
          const name = String(r.meta.model);
          let model = models.get(norm(name));
          if (model && r.meta.online) markOnline(model.id);
          if (!model) {
            model = track('models', b.insert('models', {
              name, collection: r.meta.collection as string | undefined, category: (r.meta.category as Model['category']) ?? 'autre', description: r.meta.description as string | undefined,
              photoBlobIds: photosOf(norm(name)), published: false, bom: [], laborMinutes: 0, ...(r.meta.online ? { online: true } : {}),
            }));
            models.set(norm(name), model);
          }
          const v = track('variants', b.insert('variants', { ...strip(r.record), modelId: model.id } as never));
          shopSnap(r, v.id);
          // Stock de la boutique en ligne / du tableau : autant de pièces à l'atelier (inventaire)
          const n = Number(r.meta.stock ?? 0);
          if (n > 0) stockPieces.push({ model, variant: v, n });
        }
        writeStockPieces(b, store, stockPieces, movements, track);
        // Images de la boutique : posées sur le modèle créé, ou sur un modèle existant encore sans photo (jamais
        // remplacées). Elles font partie de l'import (annulées avec lui) ; une image sans modèle à illustrer est retirée.
        const usedPhotos = new Set<string>();
        for (const key of opts.photos?.keys() ?? []) {
          const m = models.get(key);
          const blobIds = photosOf(key);
          if (!m || !blobIds.length) continue;
          const isNew = created.some((c) => c.table === 'models' && c.id === m.id);
          if (!isNew && m.photoBlobIds.length) continue;
          if (!isNew) b.update('models', m.id, { photoBlobIds: blobIds });
          for (const id of blobIds) usedPhotos.add(id);
          res.photos = (res.photos ?? 0) + blobIds.length;
        }
        for (const blobId of new Set([...(opts.photos?.values() ?? [])].flat())) {
          const blob = store.get('blobs', blobId);
          if (!blob) continue;
          if (usedPhotos.has(blobId)) created.push({ table: 'blobs', id: blobId, hlc: blob.hlc });
          else b.update('blobs', blobId, { deletedAt: now });
        }
        break;
      }
      case 'materials': {
        for (const r of rows) {
          if (filling(r)) { fill('materials', r.duplicateOf!, r.record); continue; }
          const m = track('materials', b.insert('materials', strip(r.record) as never));
          const qty = Number(r.meta.initialQty ?? 0);
          if (qty > 0) {
            movements.push({
              nature: 'adjustment', materialId: m.id, qty, weightMg: m.unit === 'mg' ? qty : undefined, ...movementMetal(m.metal, m.fineness),
              fromLocationId: OUTSIDE, toLocationId: WORKSHOP, docType: 'inventory', note: 'Stock de départ (import)',
            });
          }
        }
        break;
      }
      case 'pieces': {
        // Références manquantes : attribuées par préfixe (modèle ou désignation), à la suite des existantes
        const modelsById = new Map(store.all('models').map((m) => [m.id, m]));
        const fresh = rows.filter((r) => !filling(r) && !r.record.ref);
        const byPrefix = new Map<string, PreparedRow[]>();
        for (const r of fresh) {
          const p = refPrefixFor(modelsById.get(r.record.modelId as string) ?? { name: String(r.record.label) });
          (byPrefix.get(p) ?? byPrefix.set(p, []).get(p)!).push(r);
        }
        const taken = new Set(store.all('pieces').map((p) => p.ref));
        for (const [prefix, list] of byPrefix) {
          const refs = pieceRefs(store, prefix, list.length + 50).filter((x) => !taken.has(x));
          list.forEach((r, i) => (r.record.ref = refs[i]));
        }
        for (const r of rows) {
          if (filling(r)) { fill('pieces', r.duplicateOf!, r.record); continue; }
          const p = track('pieces', b.insert('pieces', strip(r.record) as never));
          const qty = p.seriesQty ?? 1;
          movements.push({
            nature: 'adjustment', pieceId: p.id, qty, weightMg: p.realWeightMg !== undefined ? p.realWeightMg * qty : undefined, ...movementMetal(p.metal, p.fineness),
            fromLocationId: OUTSIDE, toLocationId: WORKSHOP, docType: 'inventory', note: 'Stock de départ (import)',
          });
        }
        break;
      }
      default:
        throw new Error('Cette liste s’exporte seulement.');
    }
    if (movements.length) {
      ensureBaseLocations(b, store);
      for (const m of writeMovements(b, movements, now)) created.push({ table: 'movements', id: m.id, hlc: m.hlc });
    }
    if (created.length || res.updated) {
      const batch = b.insert('importBatches', { source: opts.source, startedAt: now, created, entity, updated: res.updated });
      res.batchId = batch.id;
    }
    const w = store.get('workshop', WORKSHOP_ID);
    if (Object.keys(onShop).length && w) b.update('workshop', WORKSHOP_ID, { eshop: { ...w.eshop, sent: { ...(w.eshop?.sent ?? {}), ...onShop } } });
  });
  return res;
}

/** Pièces créées depuis le stock d'une déclinaison : une par exemplaire (≤ 10), au-delà une série. */
function writeStockPieces(
  b: Parameters<Parameters<LocalStore['batch']>[0]>[0], store: LocalStore, list: { model: Model; variant: Variant; n: number }[], movements: NewMovement[],
  track: <T extends { id: string; hlc: string }>(table: TableName, r: T) => T,
) {
  const byPrefix = new Map<string, number>();
  for (const x of list) byPrefix.set(refPrefixFor(x.model), (byPrefix.get(refPrefixFor(x.model)) ?? 0) + (x.n > 10 ? 1 : x.n));
  const refs = new Map([...byPrefix].map(([p, n]) => [p, pieceRefs(store, p, n)]));
  for (const { model, variant: v, n } of list) {
    const series = n > 10;
    for (let k = 0; k < (series ? 1 : n); k++) {
      const qty = series ? n : 1;
      const p = track('pieces', b.insert('pieces', {
        ref: refs.get(refPrefixFor(model))!.shift()!, variantId: v.id, modelId: model.id, label: variantTitle(model, v), metal: v.metal, fineness: v.fineness,
        pricePublicCents: v.pricePublicCents, priceProCents: v.priceProCents, hallmarked: false, photoBlobIds: [], ...(series ? { seriesQty: n } : {}),
      } as never) as Piece);
      movements.push({
        nature: 'adjustment', pieceId: p.id, qty, ...movementMetal(v.metal, v.fineness), weightMg: v.refWeightMg !== undefined ? v.refWeightMg * qty : undefined,
        fromLocationId: OUTSIDE, toLocationId: WORKSHOP, docType: 'inventory', note: 'Stock de départ (import du catalogue)',
      });
    }
  }
}

// ------------------------------------------------------------------ ventes en ligne
/** Déclinaison d'une ligne de commande : SKU, identifiant de variante, puis nom du modèle (+ déclinaison). */
function findVariant(store: LocalStore, meta: Record<string, unknown>): Variant | undefined {
  const variants = live(store.all('variants'));
  const sku = norm(meta.sku);
  if (sku) {
    const v = variants.find((x) => norm(x.sku) === sku || norm(x.eshop?.variantId) === sku);
    if (v) return v;
  }
  const models = new Map(live(store.all('models')).map((m) => [m.id, m]));
  const item = norm(meta.item);
  const variant = norm(meta.variant);
  const cands = variants.filter((v) => {
    const m = models.get(v.modelId);
    if (!m) return false;
    const full = norm(`${m.name} ${v.label}`);
    return norm(m.name) === item || full === item || (item.startsWith(norm(m.name)) && (!variant || norm(v.label) === variant || item.endsWith(norm(v.label))));
  });
  if (cands.length === 1) return cands[0];
  return cands.find((v) => variant && norm(v.label) === variant) ?? cands.find((v) => item.endsWith(norm(v.label)));
}

/**
 * Vérifie les lignes de commandes contre le stock : déclinaison retrouvée et pièces disponibles à l'atelier
 * (ni en dépôt, ni au salon, ni réservées). Les pièces choisies vont dans `meta.pieceIds`.
 */
export function checkAgainstStore(store: LocalStore, prepared: PreparedTable): PreparedTable {
  if (prepared.entity !== 'eshopOrders') return prepared;
  const taken = new Set<string>();
  const pieces = live(store.all('pieces'));
  // Dernier mouvement de chaque pièce : une pièce entrée à l'atelier après la commande n'est pas celle vendue
  // (le stock lu sur la boutique tenait déjà compte de la vente).
  const lastAt = new Map<string, string>();
  for (const m of store.all('movements')) if (m.pieceId && (lastAt.get(m.pieceId) ?? '') < m.at) lastAt.set(m.pieceId, m.at);
  const today = new Date().toLocaleDateString('sv-SE');
  for (const r of prepared.rows) {
    // Déjà importée, remboursée ou annulée depuis : la vente reste, la pièce doit revenir par un retour
    if (r.duplicateOf && r.duplicateOf !== 'file' && r.errors.some((e) => /remboursée|annulée/.test(e))) {
      const sale = store.get('posSales', r.duplicateOf);
      r.errors = [`Remboursée ou annulée après son import : enregistrez le retour de la pièce (ticket ${sale?.number ?? ''})`];
      continue;
    }
    if (r.errors.length || (r.duplicateOf && r.duplicateOf !== 'file')) continue;
    const v = findVariant(store, r.meta);
    if (!v) { r.errors.push('Article introuvable dans le catalogue (importez d’abord votre catalogue, avec les mêmes références)'); continue; }
    const qty = Number(r.meta.qty ?? 1);
    const date = String(r.meta.date ?? today);
    const at = date >= today ? new Date().toISOString() : new Date(`${date}T12:00:00`).toISOString();
    const avail = pieces.filter((p) => p.variantId === v.id && !p.seriesQty && !taken.has(p.id) && isAvailable(store, p));
    const free = avail.filter((p) => (lastAt.get(p.id) ?? '') < at).slice(0, qty);
    if (free.length < qty) {
      r.errors.push(avail.length >= qty
        ? 'Pièces entrées au stock après cette commande : déjà décomptée de votre stock, rien à faire'
        : `Pas assez de pièces à l’atelier pour « ${r.meta.item} » (${free.length}/${qty})`);
      continue;
    }
    r.meta.at = at;
    free.forEach((p) => taken.add(p.id));
    r.meta.pieceIds = free.map((p) => p.id);
    r.meta.variantId = v.id;
  }
  return prepared;
}

/**
 * Acheteur d'une commande en ligne → fiche client (docs/11_ESHOP.md §4) : retrouvée par e-mail, sinon par prénom + nom
 * (fiche sans e-mail différent) ; complétée (champs vides seulement : téléphone, adresse, accord pour les nouvelles) ;
 * créée sinon, en « Particulier », et annulée avec l'import si personne n'y a touché depuis.
 */
export function eshopBuyerResolver(store: LocalStore, created: { table: TableName; id: string; hlc: string }[], res: ImportResult) {
  const clients = live(store.all('clients'));
  const byEmail = new Map(clients.filter((c) => c.email).map((c) => [norm(c.email), c]));
  const nameKey = (c: Partial<Client>) => `${norm(c.firstName)}|${norm(c.name)}`;
  const byName = new Map(clients.map((c) => [nameKey(c), c]));
  const linked = new Set<string>();
  return async (buyer?: Partial<Client>): Promise<string | undefined> => {
    if (!buyer?.name) return undefined;
    const sameName = byName.get(nameKey(buyer));
    let c = (buyer.email && byEmail.get(norm(buyer.email))) || (sameName && (!sameName.email || !buyer.email || norm(sameName.email) === norm(buyer.email)) ? sameName : undefined);
    if (c) {
      const patch = fillEmpty(c as unknown as Record<string, unknown>, strip({ email: buyer.email, phone: buyer.phone, consentMarketing: buyer.consentMarketing } as unknown as PreparedRow['record']));
      if (buyer.address && !c.address?.line1 && !c.address?.city) patch.address = buyer.address;
      if (Object.keys(patch).length && !store.isReadOnly?.()) c = (await store.update('clients', c.id, patch as never)) ?? c;
      if (!linked.has(c.id) && !created.some((x) => x.id === c!.id)) (linked.add(c.id), (res.clientsLinked = (res.clientsLinked ?? 0) + 1));
    } else {
      c = await store.insert('clients', { kind: 'b2c', ...buyer, name: buyer.name, notes: 'Client de la boutique en ligne' } as never) as Client;
      created.push({ table: 'clients', id: c.id, hlc: c.hlc });
      res.clients = (res.clients ?? 0) + 1;
    }
    if (c.email) byEmail.set(norm(c.email), c);
    byName.set(nameKey(c), c);
    return c.id;
  };
}

/** Enregistre chaque commande comme une vente (ticket, sortie de stock, livre de police), puis journalise l'import. */
export async function commitEshopOrders(store: LocalStore, prepared: PreparedTable, opts: { duplicates: DuplicateMode; source: string }): Promise<ImportResult> {
  const res: ImportResult = { created: 0, models: 0, updated: 0, skipped: 0, invalid: 0 };
  const byOrder = new Map<string, PreparedRow[]>();
  for (const r of prepared.rows) {
    // Une vente en ligne n'est jamais enregistrée deux fois, quel que soit le choix fait pour les doublons
    if (r.duplicateOf) { res.skipped++; continue; }
    if (r.errors.length || !Array.isArray(r.meta.pieceIds)) { res.invalid++; continue; }
    const ref = String(r.record.externalRef);
    (byOrder.get(ref) ?? byOrder.set(ref, []).get(ref)!).push(r);
  }
  const created: { table: TableName; id: string; hlc: string }[] = [];
  const clientFor = eshopBuyerResolver(store, created, res);
  for (const [ref, rows] of byOrder) {
    const first = rows[0]!;
    const clientId = await clientFor(first.meta.buyer as Partial<Client> | undefined);
    const lines = rows.flatMap((r) => (r.meta.pieceIds as string[]).map((pieceId) => ({ pieceId, priceCents: Number(r.meta.priceCents ?? store.get('pieces', pieceId)?.pricePublicCents ?? 0) })));
    const sale = await recordPosSale(store, {
      lines, discountCents: 0, method: (first.record.method as never) ?? 'card',
      eshop: { at: String(first.meta.at), ref, buyerName: first.record.buyerName as string | undefined, keys: rows.map((r) => r.dedupeKey!).filter(Boolean), clientId },
    });
    created.push({ table: 'posSales', id: sale.id, hlc: store.get('posSales', sale.id)!.hlc });
    res.created += rows.length;
  }
  const w = store.get('workshop', WORKSHOP_ID);
  if (w && !store.isReadOnly?.()) await store.update('workshop', WORKSHOP_ID, { eshop: { ...w.eshop, ordersImportedAt: new Date().toISOString() } });
  if (created.length) {
    const batch = await store.insert('importBatches', { source: opts.source, startedAt: new Date().toISOString(), created, entity: 'eshopOrders', updated: 0 } as never);
    res.batchId = (batch as { id: string }).id;
  }
  return res;
}

// ------------------------------------------------------------------ export vers la boutique en ligne
export { eshopExportRows } from './eshop';

/**
 * Annule un import : retire ce qu'il a créé et qui n'a pas servi depuis (fiche modifiée, pièce vendue ou déplacée,
 * matière consommée → gardée). Le stock de départ reçoit un contre-mouvement ; le journal n'est jamais effacé.
 */
export async function undoImport(store: LocalStore, batchId: string): Promise<{ removed: number; kept: number }> {
  const batch = store.get('importBatches', batchId);
  if (!batch || batch.undoneAt) return { removed: 0, kept: 0 };
  const batchMoves = new Set(batch.created.filter((c) => c.table === 'movements').map((c) => c.id));
  const allMoves = store.all('movements');
  const usedElsewhere = (field: 'pieceId' | 'materialId', id: string) => allMoves.some((m) => m[field] === id && !batchMoves.has(m.id) && !m.reverses);
  // Fiche client créée pour un acheteur en ligne : gardée si une facture, une commande, un dépôt ou une autre vente la cite
  const batchSales = new Set(batch.created.filter((c) => c.table === 'posSales').map((c) => c.id));
  const clientUsedElsewhere = (id: string) =>
    live(store.all('invoices')).some((x) => x.clientId === id) || live(store.all('orders')).some((x) => x.clientId === id)
    || live(store.all('consignments')).some((x) => x.shopId === id) || live(store.all('posSales')).some((x) => x.clientId === id && !batchSales.has(x.id));
  const remove: { table: TableName; id: string }[] = [];
  let kept = 0;
  for (const c of batch.created) {
    if (c.table === 'movements') continue;
    const cur = store.get(c.table, c.id) as { hlc: string; deletedAt?: string } | undefined;
    if (!cur || cur.deletedAt) continue;
    const used = (c.table === 'pieces' && usedElsewhere('pieceId', c.id)) || (c.table === 'materials' && usedElsewhere('materialId', c.id)) || (c.table === 'clients' && clientUsedElsewhere(c.id));
    if (cur.hlc !== c.hlc || used) { kept++; continue; }
    remove.push({ table: c.table, id: c.id });
  }
  // Un modèle reste s'il garde une déclinaison
  const removedIds = new Set(remove.map((r) => r.id));
  const keepModels = new Set(live(store.all('variants')).filter((v) => !removedIds.has(v.id)).map((v) => v.modelId));
  // Une photo reste si un modèle gardé (ou déjà là avant l'import) l'affiche encore
  const removedModels = new Set(remove.filter((r) => r.table === 'models' && !keepModels.has(r.id)).map((r) => r.id));
  const keepBlobs = new Set(live(store.all('models')).filter((m) => !removedModels.has(m.id)).flatMap((m) => m.photoBlobIds));
  const final = remove.filter((r) => !(r.table === 'models' && keepModels.has(r.id)) && !(r.table === 'blobs' && keepBlobs.has(r.id)));
  kept += remove.length - final.length;
  const subjects = new Set(final.map((r) => r.id));
  // Ventes en ligne retirées : leurs sorties de stock reçoivent un contre-mouvement (et contre-écriture au livre)
  const saleMoves = final.filter((r) => r.table === 'posSales').flatMap((r) => store.get('posSales', r.id)?.movementIds ?? []);
  const toReverse = [...saleMoves, ...allMoves.filter((m) => batchMoves.has(m.id) && ((m.pieceId && subjects.has(m.pieceId)) || (m.materialId && subjects.has(m.materialId)))).map((m) => m.id)];
  const now = new Date().toISOString();
  await store.batch((b) => {
    if (toReverse.length) reverseInBatch(b, store, toReverse, 'Annulation de l’import', now);
    for (const r of final) b.update(r.table, r.id, { deletedAt: now } as never);
    b.update('importBatches', batchId, { undoneAt: now });
  });
  return { removed: final.length, kept };
}

// ------------------------------------------------------------------ export
/** Enregistrements d'une liste (vivants, ordre d'affichage simple). */
export function exportRecords(store: LocalStore, entity: ImportTable): AnyRecord[] {
  if (entity === 'suppliers') return live(store.all('counterparties')).filter((c) => c.kind === 'supplier') as never;
  if (entity === 'catalog') {
    const models = new Map(store.all('models').map((m) => [m.id, m]));
    return live(store.all('variants'))
      .filter((v) => models.get(v.modelId) && !models.get(v.modelId)!.deletedAt)
      .sort((a, b) => (models.get(a.modelId)!.name.localeCompare(models.get(b.modelId)!.name, 'fr') || a.label.localeCompare(b.label, 'fr'))) as never;
  }
  return live(store.all(TARGET[entity]!) as never[]);
}

export function exportContext(store: LocalStore): ExportContext {
  let states: ReturnType<typeof pieceStates> | undefined;
  const locations = new Map(store.all('locations').map((l) => [l.id, l]));
  const w = workshop(store);
  return {
    categoryLabel: (c) => categoryName(store.all('catalogGroups'), c),
    get: (t, id) => (id ? (store.get(t as TableName, id) as Record<string, unknown> | undefined) : undefined),
    computed(entity, rec, key) {
      if (entity === 'materials') return materialStock(store.all('movements'), rec.id).qty;
      if (entity === 'pieces') {
        states ??= pieceStates(store.all('movements'), store.all('pieces'), store.all('locations'));
        const s = states.get(rec.id);
        if (!s) return '';
        if (key === '_status') return PIECE_STATUS_LABEL[s.status];
        return s.inStock && s.locationId ? locations.get(s.locationId)?.name ?? '' : '';
      }
      if (entity === 'invoices' && w) {
        const r = rec as never;
        return key === '_total' ? totalsOf(r, w).ttcCents : paidOf(r);
      }
      return undefined;
    },
  };
}
