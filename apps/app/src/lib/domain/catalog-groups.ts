/**
 * Catégories et collections de l'atelier (docs/17_SITE_BOUTIQUE.md §13) : nom, ordre, activation, présentation.
 * - Catégorie (type de bijou) : celles fournies (`MODEL_CATEGORIES`), réglées par une ligne `cat-{clé}`, plus celles
 *   ajoutées par l'atelier (valeur portée par le modèle = id de la ligne).
 * - Collection : reliée par son nom (`Model.collection`), comme dans les imports ; la ligne ne porte que ses réglages.
 */
import { categoryLabel } from '@orfesync/consignment';
import type { BatchWriter, BuiltinCategory, CatalogGroup, LocalStore, Model, NewRecord } from '@orfesync/db-local';
import { slugify } from '@orfesync/site-kit';
import { MODEL_CATEGORIES } from './catalog';

export type GroupKind = CatalogGroup['kind'];

export interface GroupView {
  kind: GroupKind;
  /** Catégorie : valeur de `Model.category`. Collection : clé de rapprochement du nom. */
  key: string;
  name: string;
  /** Nom affiché dans le menu du site (catégorie : pluriel). */
  plural: string;
  slug: string;
  hidden: boolean;
  past: boolean;
  builtin?: BuiltinCategory;
  description?: string;
  photoBlobId?: string;
  /** Ligne de réglages, si elle existe. */
  rec?: CatalogGroup;
}

const BUILTIN = new Map<string, string>(MODEL_CATEGORIES);
const isBuiltin = (c: string): c is BuiltinCategory => BUILTIN.has(c);
const live = <T extends { deletedAt?: string }>(rows: readonly T[]) => rows.filter((r) => !r.deletedAt);

/** « Été 2026 », « été 2026 » : même collection. */
export const collectionKey = (name?: string): string => {
  const n = name?.trim() ?? '';
  return n ? slugify(n, 120) || n.toLowerCase() : '';
};

/** Adresses uniques : la deuxième « lune » devient « lune-2 ». */
function withUniqueSlugs(list: GroupView[]): GroupView[] {
  const used = new Set<string>();
  // Les adresses enregistrées passent avant celles déduites du nom
  for (const v of [...list].sort((a, b) => Number(!!b.rec?.slug) - Number(!!a.rec?.slug))) {
    const base = v.slug;
    for (let i = 2; used.has(v.slug); i++) v.slug = `${base.slice(0, 115)}-${i}`;
    used.add(v.slug);
  }
  return list;
}

const bySort = (rank: (v: GroupView) => number) => (a: GroupView, b: GroupView) =>
  (a.rec?.sort ?? rank(a)) - (b.rec?.sort ?? rank(b)) || a.name.localeCompare(b.name, 'fr', { numeric: true });

/**
 * Catégories de l'atelier, dans l'ordre choisi. Une catégorie fournie retirée réapparaît si un modèle l'utilise encore
 * (`models` : import, autre appareil).
 */
export function categoriesOf(groups: readonly CatalogGroup[], models: readonly Pick<Model, 'category' | 'deletedAt'>[] = []): GroupView[] {
  const rows = live(groups).filter((g) => g.kind === 'category');
  const used = new Set(live(models).map((m) => m.category as string));
  const ofBuiltin = new Map(rows.filter((g) => g.builtin).map((g) => [g.builtin as string, g]));
  const view = (key: string, rec: CatalogGroup | undefined, builtin?: BuiltinCategory): GroupView => {
    const name = rec?.name || BUILTIN.get(key) || key;
    const plural = rec?.plural || (builtin && name === BUILTIN.get(key) ? categoryLabel(key, true) : name);
    return {
      kind: 'category', key, name, plural, slug: rec?.slug || slugify(builtin ? categoryLabel(key, true) : plural, 120) || `categorie-${key.slice(0, 8).toLowerCase()}`,
      hidden: !!rec?.hidden, past: false, ...(builtin ? { builtin } : {}), ...(rec ? { rec } : {}),
    };
  };
  const rank = new Map(MODEL_CATEGORIES.map(([k], i) => [k as string, i]));
  return withUniqueSlugs([
    ...MODEL_CATEGORIES.filter(([k]) => !ofBuiltin.get(k)?.removed || used.has(k)).map(([k]) => view(k, ofBuiltin.get(k), k)),
    ...rows.filter((g) => !g.builtin).map((g) => view(g.id, g)),
  ].sort(bySort((v) => rank.get(v.key) ?? 1000)));
}

/** Nom d'une catégorie dans l'atelier ; catégorie supprimée ailleurs : « Autre ». */
export function categoryName(groups: readonly CatalogGroup[], category: string): string {
  const rec = groups.find((g) => !g.deletedAt && g.kind === 'category' && (isBuiltin(category) ? g.builtin === category : g.id === category));
  return rec?.name || BUILTIN.get(category) || 'Autre';
}

/** Catégorie envoyée aux pages publiques : la clé fournie (libellés connus), ou le nom si l'atelier l'a changée ou ajoutée. */
export function publicCategory(groups: readonly CatalogGroup[], category: string): string {
  const name = categoryName(groups, category);
  return isBuiltin(category) && name === BUILTIN.get(category) ? category : name;
}

/** Collections : celles qui ont des réglages et celles portées par un modèle, dans l'ordre choisi puis par nom. */
export function collectionsOf(groups: readonly CatalogGroup[], models: readonly Pick<Model, 'collection' | 'deletedAt'>[]): GroupView[] {
  const out = new Map<string, GroupView>();
  const add = (name: string, rec?: CatalogGroup) => {
    const key = collectionKey(name);
    if (!key || out.has(key)) return;
    out.set(key, {
      kind: 'collection', key, name: name.trim(), plural: name.trim(), slug: rec?.slug || slugify(name, 120) || `collection-${out.size + 1}`,
      hidden: !!rec?.hidden, past: !!rec?.past, ...(rec?.description ? { description: rec.description } : {}), ...(rec?.photoBlobId ? { photoBlobId: rec.photoBlobId } : {}), ...(rec ? { rec } : {}),
    });
  };
  for (const g of live(groups).filter((x) => x.kind === 'collection').sort((a, b) => a.id.localeCompare(b.id))) add(g.name, g);
  for (const m of live(models)) if (m.collection) add(m.collection);
  return withUniqueSlugs([...out.values()].sort(bySort(() => 1000)));
}

/** Modèles (archivés compris) rangés dans ce groupe. */
export const inGroup = (m: Pick<Model, 'category' | 'collection'>, g: Pick<GroupView, 'kind' | 'key'>) =>
  g.kind === 'category' ? m.category === g.key : collectionKey(m.collection) === g.key;

export const groupsOf = (store: LocalStore, kind: GroupKind): GroupView[] =>
  kind === 'category' ? categoriesOf(store.all('catalogGroups'), store.all('models')) : collectionsOf(store.all('catalogGroups'), store.all('models'));

/** Changement de catégorie ou de collection depuis la dernière publication du site (suppressions comprises). */
export const groupsChangedSince = (store: LocalStore, publishedAt: string): boolean =>
  store.allWithDeleted('catalogGroups').some((g) => g.updatedAt > publishedAt);

// ---------------------------------------------------------------- actions

export type GroupPatch = Partial<Pick<CatalogGroup, 'name' | 'plural' | 'slug' | 'description' | 'photoBlobId' | 'hidden' | 'past' | 'sort' | 'removed'>>;

/** Écrit les réglages d'un groupe, en créant sa ligne au besoin (id fixe : deux appareils tombent sur la même). */
function write(b: BatchWriter, store: LocalStore, g: GroupView, patch: GroupPatch) {
  if (g.rec) return void b.update('catalogGroups', g.rec.id, patch);
  const wanted = g.builtin ? `cat-${g.builtin}` : `col-${g.key}`;
  b.insert('catalogGroups', {
    ...(store.get('catalogGroups', wanted) ? {} : { id: wanted }),
    kind: g.kind, name: g.name, ...(g.builtin ? { builtin: g.builtin } : {}), ...patch,
  } as NewRecord<CatalogGroup>);
}

function checkFree(list: GroupView[], kind: GroupKind, name: string, slug: string | undefined, self?: string) {
  if (!name) throw new Error('Donnez un nom.');
  const others = list.filter((g) => g.key !== self);
  const what = kind === 'category' ? 'Une catégorie' : 'Une collection';
  if (others.some((g) => collectionKey(g.name) === collectionKey(name))) throw new Error(`${what} porte déjà ce nom.`);
  if (slug && others.some((g) => g.slug === slug)) throw new Error(`${what} utilise déjà cette adresse.`);
}

export interface GroupInput { name: string; plural?: string; slug?: string; description?: string; photoBlobId?: string; past?: boolean }

const cleanInput = (kind: GroupKind, i: GroupInput) => {
  const name = i.name.trim().replace(/\s+/g, ' ').slice(0, 80);
  const collection = kind === 'collection';
  return {
    name,
    plural: collection ? undefined : i.plural?.trim().slice(0, 80) || undefined,
    slug: slugify(i.slug ?? '', 120) || undefined,
    description: collection ? i.description?.trim() || undefined : undefined,
    photoBlobId: collection ? i.photoBlobId : undefined,
    past: collection && i.past ? true : undefined,
  };
};

/** Ajoute une catégorie ou une collection. Renvoie sa clé (catégorie : valeur à porter par le modèle). */
export async function createGroup(store: LocalStore, kind: GroupKind, input: GroupInput): Promise<string> {
  const d = cleanInput(kind, input);
  const list = groupsOf(store, kind);
  checkFree(list, kind, d.name, d.slug);
  const sorts = list.map((g) => g.rec?.sort).filter((s): s is number => s !== undefined);
  const rec = await store.insert('catalogGroups', { kind, ...d, ...(sorts.length ? { sort: Math.max(...sorts) + 1 } : {}) });
  return kind === 'category' ? rec.id : collectionKey(d.name);
}

/** Enregistre un groupe. L'adresse du site ne change que si on la modifie ; renommer une collection suit sur ses modèles. */
export async function saveGroup(store: LocalStore, g: GroupView, input: GroupInput): Promise<void> {
  const d = cleanInput(g.kind, input);
  d.slug ??= g.slug;
  checkFree(groupsOf(store, g.kind), g.kind, d.name, d.slug, g.key);
  await store.batch((b) => {
    write(b, store, g, d);
    if (g.kind === 'collection') for (const m of store.all('models')) if (inGroup(m, g) && m.collection !== d.name) b.update('models', m.id, { collection: d.name });
  });
}

export async function setGroupHidden(store: LocalStore, g: GroupView, hidden: boolean): Promise<void> {
  await store.batch((b) => write(b, store, g, { hidden }));
}

/** Range le groupe `key` un cran avant ou après. */
export async function moveGroup(store: LocalStore, kind: GroupKind, key: string, by: -1 | 1): Promise<void> {
  const list = groupsOf(store, kind);
  const i = list.findIndex((g) => g.key === key);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
  await store.batch((b) => list.forEach((g, sort) => { if (g.rec?.sort !== sort) write(b, store, g, { sort }); }));
}

/**
 * Supprime un groupe ; ses modèles passent dans `moveTo` (catégorie : obligatoire s'il en reste ; collection : sans
 * collection à défaut). Aucun modèle n'est supprimé. Renvoie de quoi annuler.
 */
export async function deleteGroup(store: LocalStore, g: GroupView, moveTo?: GroupView): Promise<() => Promise<void>> {
  const field = g.kind === 'category' ? 'category' : 'collection';
  const models = store.all('models').filter((m) => inGroup(m, g)).map((m) => ({ id: m.id, before: m[field] }));
  if (g.kind === 'category' && models.length && (!moveTo || moveTo.key === g.key)) throw new Error('Choisissez la catégorie qui reçoit ces modèles.');
  await store.batch((b) => {
    const value = g.kind === 'category' ? moveTo?.key : moveTo?.name;
    for (const m of models) b.update('models', m.id, { [field]: value } as Partial<Model>);
    if (g.builtin) write(b, store, g, { removed: true });
    else if (g.rec) b.update('catalogGroups', g.rec.id, { deletedAt: new Date().toISOString() });
  });
  return () => store.batch((b) => {
    for (const m of models) if (store.get('models', m.id)) b.update('models', m.id, { [field]: m.before } as Partial<Model>);
    if (g.builtin) b.update('catalogGroups', g.rec?.id ?? `cat-${g.builtin}`, { removed: false });
    else if (g.rec) b.update('catalogGroups', g.rec.id, { deletedAt: undefined });
  });
}

/** Catégories fournies retirées par l'atelier (à remettre). */
export const removedBuiltins = (groups: readonly CatalogGroup[]) => live(groups).filter((g) => g.kind === 'category' && g.builtin && g.removed);

export async function restoreBuiltins(store: LocalStore): Promise<void> {
  await store.batch((b) => { for (const g of removedBuiltins(store.all('catalogGroups'))) b.update('catalogGroups', g.id, { removed: false }); });
}

/** Range plusieurs modèles d'un coup (`undefined` : inchangé ; collection vide : retirée). Renvoie de quoi annuler. */
export async function fileModels(store: LocalStore, ids: string[], to: { category?: string; collection?: string }): Promise<() => Promise<void>> {
  const before = ids.flatMap((id) => { const m = store.get('models', id); return m ? [{ id, category: m.category, collection: m.collection }] : []; });
  await store.batch((b) => {
    for (const m of before) b.update('models', m.id, { ...(to.category ? { category: to.category } : {}), ...(to.collection !== undefined ? { collection: to.collection.trim() || undefined } : {}) });
  });
  return () => store.batch((b) => { for (const { id, ...m } of before) if (store.get('models', id)) b.update('models', id, m); });
}
