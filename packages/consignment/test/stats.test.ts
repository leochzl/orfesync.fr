import { describe, expect, it } from 'vitest';
import { fairSummary, nextNumber, salesRate } from '../src';
import { depot, piece } from './fixtures';

describe('salesRate', () => {
  it('par boutique et par modèle, hors brouillons et annulés', () => {
    const c1 = depot({ id: 'c1', shopId: 'lune' });
    const c2 = depot({
      id: 'c2',
      shopId: 'soleil',
      pieces: [4, 5].map((n) => ({ ...piece(n), addedAt: '2026-09-01', addendum: 0 })),
    });
    const brouillon = depot({ id: 'c3', shopId: 'lune', status: 'draft' });
    const modelOf = (id: string) => ({ p1: 'jonc', p2: 'jonc', p3: 'anneau', p4: 'jonc' })[id];
    const r = salesRate(
      [c1, c2, brouillon],
      {
        c1: [
          { pieceId: 'p1', at: 'x', source: 'portal' },
          { pieceId: 'p3', at: 'x', source: 'statement', cancelledAt: 'y' },
        ],
        c2: [{ pieceId: 'p4', at: 'x', source: 'return' }],
        c3: [{ pieceId: 'p1', at: 'x', source: 'portal' }],
      },
      modelOf,
    );
    expect(r.byShop).toEqual({
      lune: { deposited: 3, sold: 1, rate: 1 / 3 },
      soleil: { deposited: 2, sold: 1, rate: 0.5 },
    });
    expect(r.byModel).toEqual({
      jonc: { deposited: 3, sold: 2, rate: 2 / 3 },
      anneau: { deposited: 1, sold: 0, rate: 0 },
    });
  });
  it('dépôt vide ou sans déclarations', () => {
    expect(salesRate([depot({ pieces: [] })], {}, () => 'm')).toEqual({ byShop: {}, byModel: {} });
    expect(salesRate([depot()], {}, () => undefined).byShop['shop-lune']).toEqual({ deposited: 3, sold: 0, rate: 0 });
  });
});

describe('fairSummary', () => {
  it('CA, panier moyen, frais, marge, ventilation', () => {
    const s = fairSummary({
      sales: [
        { pieceId: 'p1', priceCents: 8_000, method: 'cash' },
        { pieceId: 'p2', priceCents: 12_000, method: 'card' },
        { pieceId: 'p3', priceCents: 5_000, method: 'card' },
      ],
      fees: [{ amountCents: 15_000 }, { amountCents: 2_500 }],
      costByPiece: { p1: 2_000, p2: 3_000 },
      modelOf: (id) => (id === 'p3' ? undefined : 'jonc'),
    });
    expect(s).toEqual({
      revenueCents: 25_000,
      count: 3,
      averageCents: 8_333,
      feesCents: 17_500,
      marginCents: 25_000 - 17_500 - 5_000,
      byMethod: { cash: { count: 1, revenueCents: 8_000 }, card: { count: 2, revenueCents: 17_000 } },
      byModel: { jonc: { count: 2, revenueCents: 20_000 } },
      missingCost: ['p3'],
    });
  });
  it('salon sans vente', () => {
    expect(fairSummary({ sales: [], fees: [{ amountCents: 9_000 }], costByPiece: {} })).toMatchObject({
      revenueCents: 0,
      count: 0,
      averageCents: 0,
      marginCents: -9_000,
      byMethod: {},
      byModel: {},
    });
  });
});

describe('nextNumber', () => {
  it('numérotation continue par préfixe et par année', () => {
    expect(nextNumber('D', [], 2026)).toBe('D-2026-001');
    expect(nextNumber('D', ['D-2026-001', 'D-2026-007', 'D-2025-042', 'F-2026-100', 'D-2026-abc', 'DX-2026-500'], 2026)).toBe('D-2026-008');
    expect(nextNumber('D', ['D-2026-999'], 2026)).toBe('D-2026-1000');
  });
});
