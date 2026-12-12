import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { OUTSIDE, WORKSHOP } from '@orfesync/stock';
import { useData } from '@/lib/data';
import { ensureBaseLocations, journal, writeMovements } from '@/lib/domain/journal';
import { markPieceFound, pieceState, recordMissingPieces } from '@/lib/domain/pieces';
import { createFair, packPieces, validateFairReturn } from '@/lib/domain/fairs';
import { registryEntries } from '@/lib/domain/registry';
import { saveWorkshop } from '@/lib/domain/workshop';
import { appendEntry, verifyChain } from '@orfesync/registry';
import { defaultLabelQty, importedPieceIds, labelState, layoutSheets, markLabelsPrinted, needsLabel, nextStartCell } from '@/lib/domain/labels';

let store: LocalStore;
let n = 0;

beforeEach(async () => {
  store = await LocalStore.open(`test-pieces-labels-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
});

async function newPiece(ref: string, extra: Record<string, unknown> = {}) {
  const p = await store.insert('pieces', { ref, label: 'Bague Lien', pricePublicCents: 3800, priceProCents: 1900, hallmarked: false, photoBlobIds: [], ...extra } as never);
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    writeMovements(b, [{ nature: 'production', pieceId: p.id, qty: (extra.seriesQty as number) ?? 1, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, at: '2026-12-01T10:00:00Z' }]);
  });
  return p;
}
const stateOf = (id: string) => pieceState(journal(store), store.get('pieces', id)!, store.all('locations'));

describe('pièce retrouvée', () => {
  it('manquante à l’inventaire, puis retrouvée à l’atelier : statut et emplacement d’avant', async () => {
    const p = await newPiece('LIC-26B-0001');
    await recordMissingPieces(store, { locationId: WORKSHOP, pieceIds: [p.id] });
    expect(stateOf(p.id)).toMatchObject({ status: 'missing', inStock: false });
    const written = await markPieceFound(store, p.id, { locationId: WORKSHOP, reason: 'dans le tiroir' });
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ note: 'Retrouvée — dans le tiroir' });
    expect(stateOf(p.id)).toMatchObject({ status: 'workshop', locationId: WORKSHOP, qty: 1, inStock: true });
    expect(store.all('movements')).toHaveLength(3);
  });

  it('retrouvée ailleurs : transfert en plus du contre-mouvement', async () => {
    const p = await newPiece('LIC-26B-0002');
    await store.insert('locations', { id: 'shop1', kind: 'shop', name: 'Boutique du Panier', active: true } as never);
    await store.batch((b) => { writeMovements(b, [{ nature: 'transfer', pieceId: p.id, qty: 1, fromLocationId: WORKSHOP, toLocationId: 'shop1', at: '2026-12-02T10:00:00Z' }]); });
    await recordMissingPieces(store, { locationId: 'shop1', pieceIds: [p.id] });
    await markPieceFound(store, p.id, { locationId: WORKSHOP });
    expect(stateOf(p.id)).toMatchObject({ status: 'workshop', locationId: WORKSHOP, inStock: true });
  });

  it('manquante au retour d’un salon : contre-écriture au livre de police', async () => {
    await store.insert('deviceSeries', { letter: 'B', label: 'Test' });
    await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', preciousMetals: true });
    const p = await newPiece('LIC-26B-0004', { metal: 'au', fineness: 750, realWeightMg: 3_200 });
    const fairId = await createFair(store, { name: 'Marché de Noël', startDate: '2026-12-05', endDate: '2026-12-07' });
    await packPieces(store, fairId, [p.id]);
    await validateFairReturn(store, fairId, { returned: [], missing: [p.id] });
    expect(stateOf(p.id).status).toBe('missing');
    // Paramètres où la sortie figure au livre : écriture liée au mouvement « manquante ».
    const missing = journal(store).find((m) => m.pieceId === p.id && m.nature === 'adjustment')!;
    await store.insert('registry', appendEntry([], { at: missing.at, direction: 'out', nature: 'adjustment', movementId: missing.id, designation: 'Bague Lien', metal: 'au', fineness: 750, weightMg: 3_200, counterparty: { kind: 'anonymous', name: 'Marché de Noël' } }, { id: 'r1', series: 'B' }) as never);
    const before = registryEntries(store).length;
    const written = await markPieceFound(store, p.id, { locationId: WORKSHOP, reason: 'au fond du carton' });
    expect(written).toHaveLength(2);
    expect(stateOf(p.id)).toMatchObject({ status: 'workshop', locationId: WORKSHOP });
    const entries = registryEntries(store);
    expect(before).toBeGreaterThan(0);
    expect(entries).toHaveLength(before + 1);
    expect(entries.at(-1)!.reverses).toBeTruthy();
    expect(verifyChain(entries)).toEqual({ ok: true });
  });

  it('refuse une pièce qui n’est pas manquante, sans rien écrire', async () => {
    const p = await newPiece('LIC-26B-0003');
    await expect(markPieceFound(store, p.id, { locationId: WORKSHOP })).rejects.toThrow(/manquante/);
    expect(store.all('movements')).toHaveLength(1);
  });
});

describe('étiquettes', () => {
  it('état : jamais imprimée, prix changé, à jour', () => {
    expect(labelState({ pricePublicCents: 3800 })).toBe('never');
    expect(labelState({ pricePublicCents: 3800, labelPrintedAt: '2026-12-01T10:00:00Z', labelPriceCents: 3800 })).toBe('ok');
    expect(labelState({ pricePublicCents: 4200, labelPrintedAt: '2026-12-01T10:00:00Z', labelPriceCents: 3800 })).toBe('price_changed');
    expect(labelState({ pricePublicCents: 4200, labelPrintedAt: '2026-12-01T10:00:00Z' })).toBe('ok');
  });

  it('à imprimer seulement si la pièce est en stock', async () => {
    const p = await newPiece('LIC-26B-0010');
    expect(needsLabel(p, stateOf(p.id))).toBe(true);
    expect(needsLabel(p, { status: 'sold', qty: 0, inStock: false })).toBe(false);
    expect(needsLabel({ ...p, deletedAt: '2026-12-02T00:00:00Z' }, stateOf(p.id))).toBe(false);
  });

  it('une étiquette par exemplaire en stock pour une série', async () => {
    const s = await newPiece('SER-26B-0001', { seriesQty: 12 });
    expect(defaultLabelQty(s, stateOf(s.id))).toBe(12);
    expect(defaultLabelQty({}, undefined)).toBe(1);
    expect(defaultLabelQty({ seriesQty: 3 }, { status: 'sold', qty: 0, inStock: false })).toBe(1);
  });

  it('planches A4 : cases déjà utilisées sautées, plusieurs planches', () => {
    const labels = Array.from({ length: 70 }, (_, i) => i);
    const sheets = layoutSheets(labels, 10, 65);
    expect(sheets).toHaveLength(2);
    expect(sheets[0]!.slice(0, 10).every((c) => c === null)).toBe(true);
    expect(sheets[0]![10]).toBe(0);
    expect(sheets[1]).toHaveLength(15);
    expect(layoutSheets([1], 99, 65)[0]).toHaveLength(65);
    expect(layoutSheets([1, 2], -3, 65)[0]).toEqual([1, 2]);
    expect(nextStartCell(10, 70, 65)).toBe(15);
    expect(nextStartCell(0, 65, 65)).toBe(0);
  });

  it('marque les pièces imprimées avec le prix de l’étiquette', async () => {
    const a = await newPiece('LIC-26B-0020');
    const b = await newPiece('LIC-26B-0021');
    expect(await markLabelsPrinted(store, [a.id, b.id, a.id, 'inconnue'], { withPrice: true, at: '2026-12-12T10:00:00Z' })).toBe(2);
    expect(store.get('pieces', a.id)).toMatchObject({ labelPrintedAt: '2026-12-12T10:00:00Z', labelPriceCents: 3800 });
    await store.update('pieces', a.id, { pricePublicCents: 4500 });
    expect(labelState(store.get('pieces', a.id)!)).toBe('price_changed');
    await markLabelsPrinted(store, [b.id], { withPrice: false });
    expect(store.get('pieces', b.id)!.labelPriceCents).toBeUndefined();
  });

  it('retrouve les pièces d’un import', async () => {
    const a = await newPiece('LIC-26B-0030');
    const batch = await store.insert('importBatches', { source: 'test', startedAt: '2026-12-12T10:00:00Z', created: [{ table: 'pieces', id: a.id, hlc: a.hlc }, { table: 'models', id: 'm1', hlc: 'x' }] } as never);
    expect(importedPieceIds(store, (batch as { id: string }).id)).toEqual([a.id]);
    expect(importedPieceIds(store, 'absent')).toEqual([]);
  });
});
