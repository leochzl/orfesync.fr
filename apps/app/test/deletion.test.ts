import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { autoMap, prepareTable, readCsv } from '@orfesync/import';
import { WORKSHOP } from '@orfesync/stock';
import { buildContext, commitImport, existingKeys } from '@/lib/domain/import';
import { applyDelete, blockedSummary, materialDeleteBlock, planDelete, restoreDeleted } from '@/lib/domain/deletion';
import { nextPieceRef } from '@/lib/domain/numbering';

const importCatalog = async (store: LocalStore, text: string) => {
  const t = readCsv(text, 'test')!;
  const p = prepareTable(t, 'catalog', autoMap(t, 'catalog'), buildContext(store), existingKeys(store, 'catalog'));
  await commitImport(store, p, { duplicates: 'skip', source: 'test.csv' });
};
const model = (store: LocalStore, name: string) => store.all('models').find((m) => m.name === name)!;

describe('supprimer modèles, déclinaisons, pièces, matières', () => {
  it('modèle avec stock de départ : pièces sorties par contre-mouvement, puis tout part', async () => {
    const store = await LocalStore.open('del-1', 'd1');
    await importCatalog(store, 'Modèle;Déclinaison;Prix;Stock\nLune;S;69;2\nLune;M;69;1\nSoleil;U;40;0');
    const lune = model(store, 'Lune');
    const refs = store.all('pieces').map((p) => p.ref);
    expect(refs).toHaveLength(3);
    const plan = planDelete(store, { modelIds: [lune.id] });
    expect(plan).toMatchObject({ models: [lune.id], keptModels: [] });
    expect(plan.variants).toHaveLength(2);
    expect(plan.pieces).toHaveLength(3);
    expect(plan.reverse).toHaveLength(3);
    const movesBefore = store.all('movements').length;
    await applyDelete(store, plan);
    expect(store.get('models', lune.id)).toBeUndefined();
    expect(store.all('variants').map((v) => v.label)).toEqual(['U']);
    expect(store.all('pieces')).toHaveLength(0);
    // Journal : rien d'effacé, un contre-mouvement par entrée
    expect(store.all('movements')).toHaveLength(movesBefore + 3);
    expect(store.all('movements').filter((m) => m.reverses)).toHaveLength(3);
    // Les références déjà attribuées ne reviennent pas
    const next = nextPieceRef(store, refs[0]!.split('-')[0]!);
    expect(refs).not.toContain(next);
  });

  it('pièce vendue, en dépôt ou sur un brouillon de facture : le modèle est gardé (à archiver)', async () => {
    const store = await LocalStore.open('del-2', 'd1');
    await importCatalog(store, 'Modèle;Déclinaison;Prix;Stock\nJonc;U;45;2\nGalet;U;75;1');
    const jonc = model(store, 'Jonc');
    const galet = model(store, 'Galet');
    const piece = store.all('pieces').find((p) => p.modelId === jonc.id)!;
    await store.insert('invoices', { kind: 'invoice', series: 'F', status: 'draft', lines: [{ label: 'Jonc', nature: 'sale', qty: 1, unitPriceCents: 4500, pieceId: piece.id }], payments: [] } as never);
    const plan = planDelete(store, { modelIds: [jonc.id, galet.id] });
    expect(plan.models).toEqual([galet.id]);
    expect(plan.keptModels.map((m) => m.name)).toEqual(['Jonc']);
    expect(blockedSummary(plan.keptModels[0]!.reasons)).toBe(`${piece.ref} : sur un brouillon de facture ou de devis`);
    // Pièce seule : même règle
    expect(planDelete(store, { pieceIds: [piece.id] }).keptPieces).toHaveLength(1);
    const other = store.all('pieces').find((p) => p.modelId === jonc.id && p.id !== piece.id)!;
    expect(planDelete(store, { pieceIds: [other.id] }).pieces).toEqual([other.id]);
    // Réservée
    await store.update('pieces', other.id, { reservedAt: new Date().toISOString() });
    expect(planDelete(store, { pieceIds: [other.id] }).keptPieces[0]!.reason).toBe('réservée pour une cliente');
  });

  it('pièce déplacée (salon, dépôt) : historique, gardée ; déclinaison sans pièce : supprimée et rétablie', async () => {
    const store = await LocalStore.open('del-3', 'd1');
    await importCatalog(store, 'Modèle;Déclinaison;Prix;Stock\nPerle;A;20;1\nPerle;B;20;0');
    const p = store.all('pieces')[0]!;
    await store.insert('movements', { at: new Date().toISOString(), nature: 'transfer', pieceId: p.id, qty: 1, fromLocationId: WORKSHOP, toLocationId: 'fair-x', docType: 'fair' } as never);
    const a = store.all('variants').find((v) => v.label === 'A')!;
    const b = store.all('variants').find((v) => v.label === 'B')!;
    const plan = planDelete(store, { variantIds: [a.id, b.id] });
    expect(plan.variants).toEqual([b.id]);
    expect(plan.keptVariants[0]!.reasons[0]!.reason).toMatch(/historique/);
    expect(plan.reverse).toEqual([]);
    const { removed } = await applyDelete(store, plan);
    expect(store.get('variants', b.id)).toBeUndefined();
    await restoreDeleted(store, removed);
    expect(store.get('variants', b.id)).toBeTruthy();
    expect(store.get('pieces', p.id)).toBeTruthy();
  });

  it('matière : supprimable seulement si elle n’a jamais servi', async () => {
    const store = await LocalStore.open('del-4', 'd1');
    const unused = await store.insert('materials', { kind: 'supply', name: 'Fermoir', unit: 'piece' });
    const inBom = await store.insert('materials', { kind: 'supply', name: 'Anneau', unit: 'piece' });
    const moved = await store.insert('materials', { kind: 'supply', name: 'Perle', unit: 'piece' });
    await store.insert('models', { name: 'Collier', category: 'collier', photoBlobIds: [], published: false, bom: [{ materialId: inBom.id, qty: 2 }], laborMinutes: 0 });
    await store.insert('movements', { at: new Date().toISOString(), nature: 'adjustment', materialId: moved.id, qty: 5, fromLocationId: 'outside', toLocationId: WORKSHOP, docType: 'inventory' } as never);
    expect(materialDeleteBlock(store, unused.id)).toBeUndefined();
    expect(materialDeleteBlock(store, inBom.id)).toMatch(/nomenclature de « Collier »/);
    expect(materialDeleteBlock(store, moved.id)).toMatch(/mouvements/);
  });
});

describe('supprimer un salon créé par erreur', () => {
  it('vide : supprimé puis rétabli ; avec des ventes : gardé', async () => {
    const { createFair, deleteFair, fairDeleteBlock } = await import('@/lib/domain/fairs');
    const store = await LocalStore.open('del-fair', 'd1');
    const id = await createFair(store, { name: 'Marché de Noël', startDate: '2026-12-20', endDate: '2026-12-21' });
    const fair = store.get('fairs', id)!;
    expect(fairDeleteBlock(store, fair)).toBeUndefined();
    await deleteFair(store, fair);
    expect(store.get('fairs', id)).toBeUndefined();
    expect(store.get('locations', fair.locationId)!.active).toBe(false);
    await deleteFair(store, fair, true);
    expect(store.get('fairs', id)).toBeTruthy();
    await store.insert('posSales', { fairId: id, number: 'T-1', at: new Date().toISOString(), lines: [] } as never);
    expect(fairDeleteBlock(store, store.get('fairs', id)!)).toMatch(/ventes/);
  });
});
