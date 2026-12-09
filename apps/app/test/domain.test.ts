import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { OUTSIDE, WORKSHOP, materialStock } from '@orfesync/stock';
import { verifyChain } from '@orfesync/registry';
import { useData } from '@/lib/data';
import { ensureBaseLocations, journal, writeMovements } from '@/lib/domain/journal';
import { recordRegistry, registryEntries } from '@/lib/domain/registry';
import { nextDocNumber, nextInvoiceNumber, nextPieceRef } from '@/lib/domain/numbering';
import { DEFAULT_WORKSHOP, hiddenModules, isHiddenPath, saveWorkshop } from '@/lib/domain/workshop';

let store: LocalStore;
let n = 0;

beforeEach(async () => {
  store = await LocalStore.open(`test-domain-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'B', label: 'Test' });
  await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', preciousMetals: true });
});

describe('atelier', () => {
  it('masque fontes et registres pour un atelier fantaisie', () => {
    const h = hiddenModules({ ...DEFAULT_WORKSHOP, preciousMetals: false });
    expect(isHiddenPath('/fontes', h)).toBe(true);
    expect(isHiddenPath('/registres?onglet=police', h)).toBe(false);
    expect(isHiddenPath('/registres', h)).toBe(true);
    expect(isHiddenPath('/pieces', h)).toBe(false);
  });
});

describe('numérotation par série d’appareil', () => {
  it('numérote à la suite des documents existants', async () => {
    expect(nextDocNumber(store, 'ACH', new Date('2026-12-09'))).toBe('ACH-B-2026-0001');
    await store.insert('purchases', { kind: 'supplier', number: 'ACH-B-2026-0007', at: '2026-12-01T10:00:00Z', counterpartyId: 'x', lines: [], totalCents: 0, movementIds: [] });
    expect(nextDocNumber(store, 'ACH', new Date('2026-12-09'))).toBe('ACH-B-2026-0008');
    expect(nextInvoiceNumber(store, 'invoice', new Date('2026-12-09'))).toEqual({ number: 'F-B-2026-0001', series: 'B' });
    expect(nextPieceRef(store, 'lic', new Date('2026-12-09'))).toBe('LIC-26B-0001');
  });
});

describe('journal et livre de police', () => {
  it('écrit un achat à un particulier, chaîne le livre et calcule le stock', async () => {
    const mat = await store.insert('materials', { kind: 'metal', name: 'Or 750 — chutes', metal: 'au', fineness: 750, unit: 'mg' });
    await store.batch((b) => {
      ensureBaseLocations(b, store);
      const [m] = writeMovements(b, [{ nature: 'purchase_individual', materialId: mat.id, qty: 12_000, weightMg: 12_000, metal: 'au', fineness: 750, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, totalPriceCents: 68_400, counterpartyId: 'vendeuse-1' }]);
      recordRegistry(b, store, [{ movement: m!, ctx: { designation: 'Bague or jaune', counterparty: { kind: 'individual', name: 'Camille Martin', idDocument: { type: 'cni', number: 'X123' } } } }]);
    });
    expect(materialStock(journal(store), mat.id, { locationId: WORKSHOP }).weightMg).toBe(12_000);
    const entries = registryEntries(store);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.series).toBe('B');
    expect(verifyChain(entries)).toEqual({ ok: true });
  });

  it('refuse un mouvement invalide sans rien écrire', async () => {
    await expect(store.batch((b) => { writeMovements(b, [{ nature: 'sale', materialId: 'x', qty: 1, fromLocationId: WORKSHOP, toLocationId: 'shop' }]); })).rejects.toThrow(/hors stock/);
    expect(store.all('movements')).toHaveLength(0);
  });

  it('n’écrit rien au livre pour un atelier fantaisie', async () => {
    await saveWorkshop(store, { preciousMetals: false });
    await store.batch((b) => {
      const [m] = writeMovements(b, [{ nature: 'purchase', materialId: 'm', qty: 5_000, weightMg: 5_000, metal: 'ag', fineness: 925, fromLocationId: OUTSIDE, toLocationId: WORKSHOP }]);
      expect(recordRegistry(b, store, [{ movement: m!, ctx: { designation: 'Fil', counterparty: { kind: 'supplier', name: 'Fournisseur' } } }])).toEqual([]);
    });
  });
});
