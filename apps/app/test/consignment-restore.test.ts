import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { OUTSIDE, WORKSHOP } from '@orfesync/stock';
import { useData } from '@/lib/data';
import { ensureBaseLocations, writeMovements } from '@/lib/domain/journal';
import { saveWorkshop } from '@/lib/domain/workshop';
import {
  DEFAULT_TERMS,
  canRestoreCancelledDraft,
  cancelDraft,
  consignmentMovementCount,
  createDraft,
  createShop,
  restoreCancelledDraft,
  signConsignment,
} from '@/lib/domain/consignments';

let store: LocalStore;
let n = 0;

beforeEach(async () => {
  store = await LocalStore.open(`test-depot-restore-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'A', label: 'Test' });
  await saveWorkshop(store, { raisonSociale: 'Atelier Lune', address: { line1: '1 rue des Lices', postalCode: '35000', city: 'Rennes' } });
});

async function pieceInStock(ref: string) {
  const p = await store.insert('pieces', { ref, label: 'Bague jonc', realWeightMg: 4200, pricePublicCents: 12000, priceProCents: 6000, hallmarked: false, photoBlobIds: [] } as never);
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    writeMovements(b, [{ nature: 'production', pieceId: p.id, qty: 1, weightMg: 4200, fromLocationId: OUTSIDE, toLocationId: WORKSHOP } as never], '2026-01-05T09:00:00Z');
  });
  return p;
}

describe('brouillon de dépôt annulé', () => {
  it('se rétablit tel quel : aucun mouvement de stock n’a été écrit', async () => {
    const shop = await createShop(store, { name: 'La Grande Ourse', terms: DEFAULT_TERMS, defaultDays: 90 });
    const p = await pieceInStock('LUN-26-0001');
    const id = await createDraft(store, { shopId: shop.id, startDate: '2026-12-01', dueDate: '2027-03-01', terms: DEFAULT_TERMS, conditions: 'Vitrine', pieceIds: [p.id] });
    const before = store.get('consignments', id)!;
    const moves = store.all('movements').length;
    expect(consignmentMovementCount(store, id)).toBe(0);

    await cancelDraft(store, id);
    expect(store.get('consignments', id)!.status).toBe('cancelled');
    expect(canRestoreCancelledDraft(store, store.get('consignments', id)!)).toBe(true);

    await restoreCancelledDraft(store, id);
    const after = store.get('consignments', id)!;
    expect(after.status).toBe('draft');
    expect(after.pieces).toEqual(before.pieces);
    expect(after.conditions).toBe('Vitrine');
    expect(after.number).toBe(before.number);
    expect(store.all('movements')).toHaveLength(moves);
  });

  it('un dépôt signé (pièces parties) ne redevient pas brouillon', async () => {
    const shop = await createShop(store, { name: 'La Grande Ourse', terms: DEFAULT_TERMS, defaultDays: 90 });
    const p = await pieceInStock('LUN-26-0002');
    const id = await createDraft(store, { shopId: shop.id, startDate: '2026-12-01', dueDate: '2027-03-01', terms: DEFAULT_TERMS, pieceIds: [p.id] });
    await signConsignment(store, id, { by: 'Camille' });
    expect(consignmentMovementCount(store, id)).toBeGreaterThan(0);
    await store.update('consignments', id, { status: 'cancelled' });
    expect(canRestoreCancelledDraft(store, store.get('consignments', id)!)).toBe(false);
    await expect(restoreCancelledDraft(store, id)).rejects.toThrow(/jamais remis/);
  });
});
