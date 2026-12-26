import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { sanitizeCatalog } from '@orfesync/site-kit';
import {
  categoryName, createGroup, deleteGroup, fileModels, groupsChangedSince, groupsOf, moveGroup, publicCategory, restoreBuiltins, saveGroup, setGroupHidden, type GroupKind,
} from '@/lib/domain/catalog-groups';
import { buildSiteCatalog } from '@/lib/domain/site-catalog';
import { prepareTable } from '@orfesync/import';
import { buildContext, exportContext } from '@/lib/domain/import';

let store: LocalStore;
let n = 0;
beforeEach(async () => { store = await LocalStore.open(`groups-${++n}`, 'dev1'); });

async function model(name: string, extra: Record<string, unknown> = {}) {
  const m = await store.insert('models', { name, category: 'bague', photoBlobIds: [], published: false, bom: [], laborMinutes: 0, online: true, ...extra } as never);
  await store.insert('variants', { modelId: m.id, label: 'Unique', pricePublicCents: 5000, priceProCents: 0, priceMode: 'manual' });
  return m.id;
}
const find = (kind: GroupKind, name: string) => groupsOf(store, kind).find((g) => g.name === name)!;
const site = (photos = new Map<string, string[]>()) => sanitizeCatalog(buildSiteCatalog(store, photos));

describe('catégories', () => {
  it('ajout, renommage : adresse gardée, nom repris partout', async () => {
    const key = await createGroup(store, 'category', { name: 'Manchette', plural: 'Manchettes' });
    await model('Vague', { category: key });
    await model('Lune');
    await saveGroup(store, find('category', 'Bague'), { name: 'Anneau', plural: 'Anneaux' });
    expect(site().categories).toEqual([{ slug: 'bagues', label: 'Anneaux' }, { slug: 'manchettes', label: 'Manchettes' }]);
    expect(categoryName(store.all('catalogGroups'), key)).toBe('Manchette');
    expect(publicCategory(store.all('catalogGroups'), key)).toBe('Manchette');
    expect(publicCategory(store.all('catalogGroups'), 'bague')).toBe('Anneau');
    expect(publicCategory(store.all('catalogGroups'), 'collier')).toBe('collier');
    expect(exportContext(store).categoryLabel?.(key)).toBe('Manchette');
    expect(buildContext(store).categories).toContainEqual({ value: key, label: 'Manchette', synonyms: ['Manchettes'] });
    const rows = prepareTable({ name: 'x', headers: ['M', 'C'], rows: [['Un', 'manchettes'], ['Deux', 'Anneaux'], ['Trois', 'bagues'], ['Bague Lune', '']] } as never, 'catalog', { M: '_model', C: '_category' }, buildContext(store)).rows;
    expect(rows.map((r) => r.meta.category)).toEqual([key, 'bague', 'bague', 'bague']);
    await expect(createGroup(store, 'category', { name: ' anneau ' })).rejects.toThrow('déjà ce nom');
    await expect(createGroup(store, 'category', { name: 'Bijou', slug: 'bagues' })).rejects.toThrow('déjà cette adresse');
  });

  it('désactivée : hors du menu, le modèle reste en vente', async () => {
    await model('Lune');
    await setGroupHidden(store, find('category', 'Bague'), true);
    const c = site();
    expect(c.categories).toEqual([]);
    expect(c.products).toHaveLength(1);
    expect(c.products[0]!.category).toBeUndefined();
  });

  it('suppression : modèles déplacés, annulation, remise des catégories d’origine', async () => {
    const id = await model('Lune');
    const bague = find('category', 'Bague');
    await expect(deleteGroup(store, bague)).rejects.toThrow();
    const undo = await deleteGroup(store, bague, find('category', 'Autre'));
    expect(store.get('models', id)!.category).toBe('autre');
    expect(find('category', 'Bague')).toBeUndefined();
    await undo();
    expect(store.get('models', id)!.category).toBe('bague');
    expect(find('category', 'Bague')).toBeDefined();
    await deleteGroup(store, find('category', 'Broche'));
    expect(find('category', 'Broche')).toBeUndefined();
    await restoreBuiltins(store);
    expect(find('category', 'Broche')).toBeDefined();
  });

  it('ordre choisi, repris sur le site', async () => {
    await model('Lune');
    await model('Mer', { category: 'collier' });
    expect(site().categories.map((c) => c.slug)).toEqual(['colliers', 'bagues']);
    await moveGroup(store, 'category', 'bague', -1);
    await moveGroup(store, 'category', 'bague', -1);
    expect(site().categories.map((c) => c.slug)).toEqual(['bagues', 'colliers']);
  });
});

describe('collections', () => {
  it('déduites des modèles, sans doublon de casse ; renommer suit sur les modèles et garde l’adresse', async () => {
    const a = await model('A', { collection: 'Été 2026' });
    const b = await model('B', { collection: 'été 2026' });
    expect(groupsOf(store, 'collection')).toHaveLength(1);
    await saveGroup(store, groupsOf(store, 'collection')[0]!, { name: 'Marée' });
    expect([a, b].map((id) => store.get('models', id)!.collection)).toEqual(['Marée', 'Marée']);
    expect(site().collections).toEqual([{ slug: 'ete-2026', name: 'Marée' }]);
    // L'ancien nom réutilisé est une autre collection, avec une autre adresse
    await model('C', { collection: 'Été 2026' });
    expect(site().collections.map((c) => c.slug).sort()).toEqual(['ete-2026', 'ete-2026-2']);
  });

  it('description, photo et collection passée arrivent sur le site ; vide : absente', async () => {
    await createGroup(store, 'collection', { name: 'Ciel', description: 'Le soir.', photoBlobId: 'b1', past: true });
    await createGroup(store, 'collection', { name: 'Vide' });
    await model('Envol', { collection: 'Ciel' });
    const rec = find('collection', 'Ciel').rec!;
    expect(site(new Map([[rec.id, ['https://x.fr/p.jpg']]])).collections).toEqual([
      { slug: 'ciel', name: 'Ciel', description: 'Le soir.', image: { url: 'https://x.fr/p.jpg', alt: 'Ciel' }, archived: true },
    ]);
  });

  it('désactivée, supprimée, annulée ; publication à refaire', async () => {
    const id = await model('A', { collection: 'Liens' });
    const before = new Date(Date.now() - 1000).toISOString();
    expect(groupsChangedSince(store, before)).toBe(false);
    await setGroupHidden(store, find('collection', 'Liens'), true);
    expect(groupsChangedSince(store, before)).toBe(true);
    expect(site().collections).toEqual([]);
    const undo = await deleteGroup(store, find('collection', 'Liens'));
    expect(store.get('models', id)!.collection).toBeUndefined();
    expect(groupsOf(store, 'collection')).toEqual([]);
    await undo();
    expect(find('collection', 'Liens').hidden).toBe(true);
    expect(store.get('models', id)!.collection).toBe('Liens');
  });

  it('range plusieurs modèles, avec annulation', async () => {
    const ids = [await model('A', { collection: 'Liens' }), await model('B')];
    const undo = await fileModels(store, ids, { category: 'collier', collection: 'Ciel' });
    expect(ids.map((i) => store.get('models', i)!.collection)).toEqual(['Ciel', 'Ciel']);
    await undo();
    expect(ids.map((i) => store.get('models', i)!.collection)).toEqual(['Liens', undefined]);
    expect(store.get('models', ids[0]!)!.category).toBe('bague');
  });
});

it('base d’avant (version 1) : ouverte sans perte, nouvelle table disponible', async () => {
  const old = new Dexie('groups-old');
  old.version(1).stores({ _meta: 'key', models: 'id, hlc, collection' });
  await old.table('models').put({ id: 'm1', hlc: '0', name: 'Lune', category: 'bague', collection: 'Liens' });
  old.close();
  const s = await LocalStore.open('groups-old', 'dev1');
  expect(s.get('models', 'm1')?.name).toBe('Lune');
  await setGroupHidden(s, groupsOf(s, 'collection')[0]!, true);
  expect(s.all('catalogGroups')).toHaveLength(1);
});
