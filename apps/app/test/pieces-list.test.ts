import { describe, expect, it } from 'vitest';
import { OUTSIDE, WORKSHOP, type Location, type Movement } from '@orfesync/stock';
import type { Piece } from '@orfesync/db-local';
import { daysSince, modelPieceStats, pieceInFilter, pieceState, pieceStates, pieceTodos, sortPieceRows, type PieceState } from '@/lib/domain/pieces';

const locations: Location[] = [
  { id: WORKSHOP, name: 'Atelier', kind: 'workshop', active: true } as Location,
  { id: 'shop1', name: 'Boutique', kind: 'shop', active: true } as Location,
];
let k = 0;
const mv = (pieceId: string, nature: Movement['nature'], from: string, to: string, at: string, extra: Partial<Movement> = {}): Movement => ({ id: `m${++k}`, at, nature, pieceId, qty: 1, fromLocationId: from, toLocationId: to, ...extra });
const piece = (id: string, extra: Partial<Piece> = {}): Piece => ({
  id, ref: id.toUpperCase(), label: id, pricePublicCents: 1000, priceProCents: 500, hallmarked: false, photoBlobIds: [], createdAt: '2026-01-01T00:00:00Z', updatedAt: '', hlc: '', ...extra,
} as Piece);

describe('pieceState.last', () => {
  it('donne le dernier mouvement effectif (contre-mouvements écartés)', () => {
    const ms = [
      mv('a', 'production', OUTSIDE, WORKSHOP, '2026-01-01T10:00:00Z'),
      mv('a', 'transfer', WORKSHOP, 'shop1', '2026-02-01T10:00:00Z', { docType: 'consignment', docId: 'c1' }),
    ];
    const s = pieceState(ms, { id: 'a' }, locations);
    expect(s.status).toBe('consigned');
    expect(s.last).toMatchObject({ at: '2026-02-01T10:00:00Z', docType: 'consignment', docId: 'c1' });
    const back = { ...mv('a', 'transfer', 'shop1', WORKSHOP, '2026-02-02T10:00:00Z'), reverses: ms[1]!.id };
    expect(pieceState([...ms, back], { id: 'a' }, locations).last?.at).toBe('2026-01-01T10:00:00Z');
  });
});

describe('pieceInFilter', () => {
  const inStock: PieceState = { status: 'workshop', qty: 1, inStock: true, locationId: WORKSHOP };
  const sold: PieceState = { status: 'sold', qty: 0, inStock: false, locationId: OUTSIDE };
  it('stock, toutes, statut', () => {
    expect(pieceInFilter('stock', piece('a'), inStock)).toBe(true);
    expect(pieceInFilter('stock', piece('a'), sold)).toBe(false);
    expect(pieceInFilter('all', piece('a'), sold)).toBe(true);
    expect(pieceInFilter('sold', piece('a'), sold)).toBe(true);
    expect(pieceInFilter('workshop', piece('a'), sold)).toBe(false);
  });
  it('étiquettes : en stock et jamais imprimée ou prix changé', () => {
    expect(pieceInFilter('etiquettes', piece('a'), inStock)).toBe(true);
    expect(pieceInFilter('etiquettes', piece('a', { labelPrintedAt: '2026-01-02', labelPriceCents: 1000 }), inStock)).toBe(false);
    expect(pieceInFilter('etiquettes', piece('a', { labelPrintedAt: '2026-01-02', labelPriceCents: 900 }), inStock)).toBe(true);
    expect(pieceInFilter('etiquettes', piece('a'), sold)).toBe(false);
  });
});

describe('sortPieceRows', () => {
  const rows = [
    { p: piece('b', { pricePublicCents: 3000, realWeightMg: 2000, createdAt: '2026-03-01' }), s: { last: { at: '2026-03-05', nature: 'production' as const } } },
    { p: piece('a', { pricePublicCents: 1000, createdAt: '2026-02-01' }), s: { last: { at: '2026-02-02', nature: 'production' as const } } },
    { p: piece('c', { pricePublicCents: 2000, realWeightMg: 5000, createdAt: '2026-01-01' }), s: undefined },
  ];
  const refs = (sort: string) => sortPieceRows(rows, sort).map((r) => r.p.id);
  it('trie sans modifier la liste', () => {
    expect(refs('recentes')).toEqual(['b', 'a', 'c']);
    expect(refs('inconnu')).toEqual(['b', 'a', 'c']);
    expect(refs('ref')).toEqual(['a', 'b', 'c']);
    expect(refs('prix')).toEqual(['b', 'c', 'a']);
    expect(refs('prix-asc')).toEqual(['a', 'c', 'b']);
    expect(refs('poids')).toEqual(['c', 'b', 'a']);
    expect(refs('anciennes')).toEqual(['c', 'a', 'b']);
    expect(rows.map((r) => r.p.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('pieceTodos / daysSince', () => {
  const inStock = { status: 'workshop' as const, inStock: true };
  it('rien pour une pièce vendue, « manquante » seule pour une manquante', () => {
    expect(pieceTodos(piece('a'), { status: 'sold', inStock: false })).toEqual([]);
    expect(pieceTodos(piece('a'), { status: 'missing', inStock: false })).toEqual(['missing']);
  });
  it('prix, étiquette, poids', () => {
    expect(pieceTodos(piece('a', { pricePublicCents: 0 }), inStock, { weighable: true })).toEqual(['no_price', 'label_never', 'no_weight']);
    expect(pieceTodos(piece('a', { labelPrintedAt: 'x', labelPriceCents: 1, realWeightMg: 10 }), inStock, { weighable: true })).toEqual(['label_price']);
    expect(pieceTodos(piece('a', { labelPrintedAt: 'x' }), inStock)).toEqual([]);
  });
  it('daysSince', () => {
    expect(daysSince('2026-01-01T00:00:00Z', new Date('2026-01-11T12:00:00Z'))).toBe(10);
    expect(daysSince('2027-01-01T00:00:00Z', new Date('2026-01-01T00:00:00Z'))).toBe(0);
    expect(daysSince(undefined)).toBeUndefined();
  });
});

describe('modelPieceStats', () => {
  it('stock, valeur, hors atelier, ventes (retours et annulations déduits), étiquettes', () => {
    const pieces = [piece('a', { modelId: 'M' }), piece('b', { modelId: 'M', labelPrintedAt: 'x', labelPriceCents: 1000 }), piece('c', { modelId: 'M' }), piece('d', { modelId: 'M' })];
    const sale = mv('c', 'sale', WORKSHOP, OUTSIDE, '2026-03-01T00:00:00Z');
    const ms = [
      ...['a', 'b', 'c', 'd'].map((id) => mv(id, 'production', OUTSIDE, WORKSHOP, '2026-01-01T00:00:00Z')),
      mv('b', 'transfer', WORKSHOP, 'shop1', '2026-02-01T00:00:00Z'),
      sale,
      mv('d', 'sale', WORKSHOP, OUTSIDE, '2026-03-02T00:00:00Z'),
      { ...mv('d', 'sale', OUTSIDE, WORKSHOP, '2026-03-03T00:00:00Z'), reverses: undefined, id: 'rev' } as Movement,
    ];
    // d : vente annulée par contre-mouvement → de nouveau en stock, non comptée.
    ms[ms.length - 1] = { ...ms[ms.length - 1]!, reverses: ms[ms.length - 2]!.id };
    const states = pieceStates(ms, pieces, locations);
    const st = modelPieceStats(pieces, states, ms).get('M')!;
    expect(st).toMatchObject({ stock: 3, valueCents: 3000, away: 1, sold: 1, toLabel: 2, missing: 0 });
    expect(st.lastSoldAt).toBe(sale.at);
  });
});
