import { finenessLabel, isPrecious, type Fineness, type Metal } from '@orfesync/metals';
import { OUTSIDE, WORKSHOP, materialStock, reverseMovement, type Movement } from '@orfesync/stock';
import { appendEntry, reversalDraft, reversedIds, type RegistryEntry } from '@orfesync/registry';
import type { BatchWriter, LocalStore, Material, MovementRecord, RegistryRecord } from '@orfesync/db-local';
import { db } from '../data';
import { ensureBaseLocations, writeMovements } from './journal';
import { deviceLetter, registryEntries } from './registry';

/**
 * Matières (docs/3_DB_SCHEMA.md §2.2) et corrections du journal.
 * Le stock ne se saisit jamais : il se calcule à partir des mouvements. Un inventaire = un mouvement `adjustment` ;
 * une erreur = un contre-mouvement (+ contre-écriture au livre de police si le mouvement y figurait).
 */

export type MaterialInput = Omit<Material, 'id' | 'createdAt' | 'updatedAt' | 'hlc' | 'deviceId' | 'deletedAt'>;

const BASE_KEYS = ['createdAt', 'updatedAt', 'hlc', 'deviceId', 'deletedAt'] as const;
function stripBase<T extends object>(r: T): T {
  const out = { ...r } as Record<string, unknown>;
  for (const k of BASE_KEYS) delete out[k];
  return out as T;
}


/** Nom proposé pour une matière : « Argent 925 ‰ — déchets ». */
export function defaultMaterialName(metal: Metal, fineness: Fineness | undefined, form: Material['form']): string {
  const f = { scrap: 'vieux bijoux et chutes', ingot: 'lingot', wire: 'fil', sheet: 'plaque', tube: 'tube', chain: 'chaîne', grain: 'grenaille', other: 'divers' }[form ?? 'other'];
  return `${finenessLabel(metal, fineness)} — ${f}`;
}

/** Contrôle d'une fiche matière (messages en français). */
export function materialErrors(m: Partial<MaterialInput>): string[] {
  const e: string[] = [];
  if (!m.name?.trim()) e.push('Donnez un nom à la matière.');
  if (m.kind === 'metal') {
    if (!m.metal) e.push('Choisissez le métal.');
    if (isPrecious(m.metal) && !m.fineness) e.push('Le titre (‰) est obligatoire pour un métal précieux.');
    if (m.fineness !== undefined && (!Number.isInteger(m.fineness) || m.fineness <= 0 || m.fineness > 1000)) e.push('Le titre doit être un entier entre 1 et 1000 ‰.');
  }
  if (m.alertThreshold !== undefined && (!Number.isInteger(m.alertThreshold) || m.alertThreshold < 0)) e.push('Seuil d’alerte invalide.');
  return e;
}

/**
 * Crée une matière. Un stock de départ éventuel est écrit comme un mouvement `adjustment` « Stock initial »
 * (hors stock → atelier), jamais comme une valeur saisie.
 */
export async function createMaterial(input: MaterialInput, initial?: { qty: number; weightMg?: number; note?: string }): Promise<string> {
  const errors = materialErrors(input);
  if (errors.length) throw new Error(errors.join(' '));
  const store = db();
  let id = '';
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    id = b.newId();
    b.insert('materials', { ...input, name: input.name.trim(), id });
    if (initial && initial.qty > 0) {
      writeMovements(b, [{
        nature: 'adjustment', materialId: id, qty: initial.qty, weightMg: initial.weightMg ?? (input.unit === 'mg' ? initial.qty : undefined),
        metal: input.metal, fineness: input.fineness, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, docType: 'inventory', note: initial.note ?? 'Stock initial',
      }]);
    }
  });
  return id;
}

/** Modifie la fiche (nom, seuil, coût…). Le métal et le titre ne changent plus dès qu'il existe des mouvements. */
export async function updateMaterial(id: string, patch: Partial<MaterialInput>): Promise<void> {
  const store = db();
  const cur = store.get('materials', id);
  if (!cur) throw new Error('Matière introuvable.');
  const next = { ...cur, ...patch };
  const errors = materialErrors(next);
  if (errors.length) throw new Error(errors.join(' '));
  const used = store.all('movements').some((m) => m.materialId === id);
  if (used && (patch.metal !== undefined && patch.metal !== cur.metal || patch.fineness !== undefined && patch.fineness !== cur.fineness || patch.unit !== undefined && patch.unit !== cur.unit)) {
    throw new Error('Cette matière a déjà des mouvements : son métal, son titre et son unité ne peuvent plus changer. Créez une nouvelle matière.');
  }
  await store.update('materials', id, patch);
}

/**
 * Trouve (ou crée, dans le lot) la matière d'un métal et d'un titre pour une forme donnée :
 * « Or 750 ‰ — vieux bijoux et chutes » pour un rachat, « … — lingot » pour une fonte.
 * `cache` évite de créer deux fois la même matière dans un même lot.
 */
export function ensureMetalMaterial(b: BatchWriter, store: LocalStore, metal: Metal, fineness: Fineness | undefined, form: NonNullable<Material['form']>, cache = new Map<string, string>()): string {
  const key = `${metal}:${fineness ?? 0}:${form}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const found = store.all('materials').find((m) => m.kind === 'metal' && !m.archived && m.metal === metal && (m.fineness ?? 0) === (fineness ?? 0) && m.form === form);
  if (found) {
    cache.set(key, found.id);
    return found.id;
  }
  const id = b.newId();
  b.insert('materials', { id, kind: 'metal', name: defaultMaterialName(metal, fineness, form), metal, fineness, form, unit: 'mg' });
  cache.set(key, id);
  return id;
}

/**
 * Inventaire : la quantité comptée à un emplacement donne un ajustement (écart constaté), motif obligatoire.
 * `countedQty` est dans l'unité de la matière (mg pour un métal). Renvoie l'écart écrit (0 = rien à faire).
 */
export async function adjustMaterialStock(input: { materialId: string; locationId: string; countedQty: number; reason: string }): Promise<number> {
  const store = db();
  const mat = store.get('materials', input.materialId);
  if (!mat) throw new Error('Matière introuvable.');
  if (!input.reason.trim()) throw new Error('Indiquez le motif de l’ajustement (pesée d’inventaire, perte, erreur de saisie…).');
  if (!Number.isInteger(input.countedQty) || input.countedQty < 0) throw new Error('Quantité comptée invalide.');
  if (input.locationId === OUTSIDE) throw new Error('Choisissez un emplacement de l’atelier.');
  const current = materialStock(store.all('movements'), mat.id, { locationId: input.locationId }).qty;
  const diff = input.countedQty - current;
  if (diff === 0) return 0;
  const qty = Math.abs(diff);
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    writeMovements(b, [{
      nature: 'adjustment', materialId: mat.id, qty, weightMg: mat.unit === 'mg' ? qty : undefined, metal: mat.metal, fineness: mat.fineness,
      fromLocationId: diff > 0 ? OUTSIDE : input.locationId, toLocationId: diff > 0 ? input.locationId : OUTSIDE, docType: 'inventory', note: input.reason.trim(),
    }]);
  });
  return diff;
}

/** Mouvement déjà annulé par un contre-mouvement, ou contre-mouvement lui-même : plus rien à corriger. */
export function canReverse(m: Movement, all: readonly Movement[]): boolean {
  return !m.reverses && !all.some((x) => x.reverses === m.id);
}

/**
 * Dans un lot : contre-mouvement de chaque mouvement encore actif, et contre-écriture au livre de police pour chacune
 * de ses écritures non encore annulées (chaînée dans la série de cet appareil). Ne pas appeler `recordRegistry`
 * dans le même lot (les deux calculeraient la suite de la chaîne séparément).
 */
export function reverseInBatch(b: BatchWriter, store: LocalStore, movementIds: string[], reason: string, at = new Date().toISOString()): { movements: MovementRecord[]; entries: RegistryRecord[] } {
  const all = store.all('movements');
  const registry = registryEntries(store);
  const alreadyReversedEntries = reversedIds(registry);
  const series = deviceLetter(store);
  const chain: RegistryEntry[] = registry.filter((e) => e.series === series);
  const why = reason.trim();
  const movements: MovementRecord[] = [];
  const entries: RegistryRecord[] = [];
  for (const id of movementIds) {
    const m = store.get('movements', id);
    if (!m || !canReverse(m, all)) continue;
    const { id: _drop, ...counter } = reverseMovement(stripBase(m) as Movement, { id: 'pending', at, note: why ? `Correction : ${why}` : `Annulation du mouvement du ${m.at.slice(0, 10)}` });
    const [rec] = writeMovements(b, [counter]);
    if (!rec) continue;
    movements.push(rec);
    for (const e of registry) {
      if (e.movementId !== m.id || e.reverses || alreadyReversedEntries.has(e.id)) continue;
      const draft = { ...reversalDraft(e, at, why || undefined), movementId: rec.id };
      const entry = appendEntry(chain, draft, { id: b.newId(), series });
      chain.push(entry);
      alreadyReversedEntries.add(e.id);
      entries.push(b.insert('registry', entry as never) as RegistryRecord);
    }
  }
  return { movements, entries };
}

/** Corrige des mouvements (contre-mouvements + contre-écritures) en un seul lot atomique. */
export async function correctMovements(movementIds: string[], reason: string): Promise<number> {
  if (!reason.trim()) throw new Error('Indiquez le motif de la correction.');
  const store = db();
  let n = 0;
  await store.batch((b) => {
    n = reverseInBatch(b, store, movementIds, reason).movements.length;
  });
  return n;
}

/**
 * Contre-écriture seule, pour une écriture du livre dont le mouvement n'est plus annulable (déjà corrigé,
 * ou reçu d'un autre appareil sans son mouvement). Sinon, préférer `correctMovements` qui corrige les deux.
 */
export async function reverseRegistryEntry(entryId: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error('Indiquez le motif de la contre-écriture.');
  const store = db();
  const all = registryEntries(store);
  const target = all.find((e) => e.id === entryId);
  if (!target) throw new Error('Écriture introuvable.');
  if (reversedIds(all).has(entryId)) throw new Error('Cette écriture a déjà une contre-écriture.');
  const m = target.movementId ? store.get('movements', target.movementId) : undefined;
  if (m && canReverse(m, store.all('movements'))) {
    await correctMovements([m.id], reason);
    return;
  }
  await store.batch((b) => {
    const series = deviceLetter(store);
    const chain = all.filter((e) => e.series === series);
    const entry = appendEntry(chain, reversalDraft(target, new Date().toISOString(), reason.trim()), { id: b.newId(), series });
    b.insert('registry', entry as never);
  });
}
