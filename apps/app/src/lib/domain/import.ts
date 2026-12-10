/**
 * Import / export des listes (docs/10_IMPORT_EXPORT.md) : écriture d'un import préparé par `@orfesync/import`
 * en un seul lot, annulation, données d'export.
 * Le stock ne s'importe jamais comme une valeur : un « stock de départ » (matière, pièce) devient un mouvement
 * d'inventaire hors stock → atelier ; annuler l'import écrit le contre-mouvement, rien n'est effacé du journal.
 */
import { ENTITIES, fillEmpty, norm, type AnyRecord, type BuildContext, type ExportContext, type ImportTable, type PreparedRow, type PreparedTable } from '@orfesync/import';
import { OUTSIDE, WORKSHOP, materialStock } from '@orfesync/stock';
import type { LocalStore, Model, TableName, Workshop } from '@orfesync/db-local';
import { ensureBaseLocations, writeMovements, type NewMovement } from './journal';
import { reverseInBatch } from './materials';
import { PIECE_STATUS_LABEL, movementMetal, pieceRefs, pieceStates, refPrefixFor } from './pieces';
import { paidOf, totalsOf } from './invoices';
import { WORKSHOP_ID } from '@orfesync/db-local';

export type DuplicateMode = 'skip' | 'fill' | 'import';
export interface ImportResult {
  /** Lignes importées (enregistrements de la liste). */
  created: number;
  /** Modèles créés pour accueillir les déclinaisons (catalogue). */
  models: number;
  updated: number;
  skipped: number;
  invalid: number;
  batchId?: string;
}

/** Table de l'app où s'écrit chaque liste importée. */
export const TARGET: Partial<Record<ImportTable, TableName>> = {
  clients: 'clients', catalog: 'variants', materials: 'materials', pieces: 'pieces', expenses: 'expenses', suppliers: 'counterparties', orders: 'orders', invoices: 'invoices',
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
  };
}

/** Clés de doublon des fiches existantes → id (même calcul que pour les lignes importées). */
export function existingKeys(store: LocalStore, entity: ImportTable): Map<string, string> {
  const spec = ENTITIES[entity];
  const out = new Map<string, string>();
  const add = (rec: Record<string, unknown> & { id: string }, meta?: Record<string, unknown>) => {
    const k = spec.dedupeKey?.(rec, meta);
    if (k && !out.has(k)) out.set(k, rec.id);
  };
  if (entity === 'catalog') {
    const models = new Map(store.all('models').map((m) => [m.id, m]));
    for (const v of live(store.all('variants'))) add(v as never, { model: models.get(v.modelId)?.name });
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
export async function commitImport(store: LocalStore, prepared: PreparedTable, opts: { duplicates: DuplicateMode; source: string }): Promise<ImportResult> {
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
    const track = <T extends { id: string; hlc: string }>(table: TableName, r: T) => (created.push({ table, id: r.id, hlc: r.hlc }), table === 'models' ? res.models++ : res.created++, r);
    const fill = (table: TableName, id: string, rec: Record<string, unknown>) => {
      const cur = store.get(table, id) as Record<string, unknown> | undefined;
      if (!cur) return;
      const patch = fillEmpty(cur, strip(rec as PreparedRow['record']));
      if (Object.keys(patch).length) (b.update(table, id, patch as never), res.updated++);
      else res.skipped++;
    };
    const filling = (r: PreparedRow) => opts.duplicates === 'fill' && r.duplicateOf && r.duplicateOf !== 'file';
    const movements: NewMovement[] = [];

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
        for (const r of rows) {
          if (filling(r)) { fill('variants', r.duplicateOf!, r.record); continue; }
          const name = String(r.meta.model);
          let model = models.get(norm(name));
          if (!model) {
            model = track('models', b.insert('models', {
              name, collection: r.meta.collection as string | undefined, category: (r.meta.category as Model['category']) ?? 'autre', description: r.meta.description as string | undefined,
              photoBlobIds: [], published: false, bom: [], laborMinutes: 0,
            }));
            models.set(norm(name), model);
          }
          track('variants', b.insert('variants', { ...strip(r.record), modelId: model.id } as never));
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
  });
  return res;
}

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
  const remove: { table: TableName; id: string }[] = [];
  let kept = 0;
  for (const c of batch.created) {
    if (c.table === 'movements') continue;
    const cur = store.get(c.table, c.id) as { hlc: string; deletedAt?: string } | undefined;
    if (!cur || cur.deletedAt) continue;
    const used = (c.table === 'pieces' && usedElsewhere('pieceId', c.id)) || (c.table === 'materials' && usedElsewhere('materialId', c.id));
    if (cur.hlc !== c.hlc || used) { kept++; continue; }
    remove.push({ table: c.table, id: c.id });
  }
  // Un modèle reste s'il garde une déclinaison
  const removedIds = new Set(remove.map((r) => r.id));
  const keepModels = new Set(live(store.all('variants')).filter((v) => !removedIds.has(v.id)).map((v) => v.modelId));
  const final = remove.filter((r) => !(r.table === 'models' && keepModels.has(r.id)));
  kept += remove.length - final.length;
  const subjects = new Set(final.map((r) => r.id));
  const toReverse = allMoves.filter((m) => batchMoves.has(m.id) && ((m.pieceId && subjects.has(m.pieceId)) || (m.materialId && subjects.has(m.materialId)))).map((m) => m.id);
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
