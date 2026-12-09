import { describe, expect, it } from 'vitest';
import {
  OUTSIDE,
  WORKSHOP,
  materialStock,
  reverseMovement,
  stockAlerts,
  stockByLocation,
  stockKey,
} from '../src';
import { FOUNDRY, SHOP, mv } from './helpers';

describe('stock par emplacement', () => {
  it('ajoute les entrées à l’atelier et ne compte jamais « hors stock »', () => {
    const stock = stockByLocation([mv({ qty: 100_000, weightMg: 100_000 })]);
    expect(stock.get(stockKey('ag925', WORKSHOP))).toEqual({ qty: 100_000, weightMg: 100_000 });
    expect(stock.has(stockKey('ag925', OUTSIDE))).toBe(false);
    expect(stock.size).toBe(1);
  });

  it('retire du départ et ajoute à l’arrivée', () => {
    const stock = stockByLocation([
      mv({ qty: 10_000, weightMg: 10_000 }),
      mv({ nature: 'transfer', qty: 4_000, weightMg: 4_000, fromLocationId: WORKSHOP, toLocationId: FOUNDRY }),
    ]);
    expect(stock.get(stockKey('ag925', WORKSHOP))).toEqual({ qty: 6_000, weightMg: 6_000 });
    expect(stock.get(stockKey('ag925', FOUNDRY))).toEqual({ qty: 4_000, weightMg: 4_000 });
  });

  it('ignore les mouvements de pièces', () => {
    const stock = stockByLocation([
      mv({ materialId: undefined, pieceId: 'p1', qty: 1, nature: 'production' }),
    ]);
    expect(stock.size).toBe(0);
  });

  it('retire les lignes revenues à zéro (contre-mouvement)', () => {
    const achat = mv({ qty: 5_000, weightMg: 5_000 });
    const stock = stockByLocation([achat, reverseMovement(achat, { id: 'r1', at: '2026-12-02T00:00:00Z' })]);
    expect(stock.size).toBe(0);
  });

  it('compte un poids nul quand il manque (matière à la pièce)', () => {
    const stock = stockByLocation([
      mv({ materialId: 'fermoir', qty: 20, weightMg: undefined, metal: undefined }),
    ]);
    expect(stock.get(stockKey('fermoir', WORKSHOP))).toEqual({ qty: 20, weightMg: 0 });
  });

  it('exclut par défaut la matière des clientes, sauf demande', () => {
    const bague = mv({
      nature: 'client_material_in',
      materialId: 'bague-lea',
      clientOwned: true,
      qty: 4_200,
      weightMg: 4_200,
    });
    expect(stockByLocation([bague]).size).toBe(0);
    expect(
      stockByLocation([bague], { includeClientOwned: true }).get(stockKey('bague-lea', WORKSHOP))?.qty,
    ).toBe(4_200);
  });
});

describe('stock d’une matière', () => {
  const journal = [
    mv({ qty: 100_000, weightMg: 100_000 }),
    mv({ nature: 'transfer', qty: 10_000, weightMg: 10_000, fromLocationId: WORKSHOP, toLocationId: SHOP }),
    mv({
      nature: 'consumption',
      qty: 38_000,
      weightMg: 38_000,
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
    }),
    mv({ materialId: 'au750', metal: 'au', fineness: 750, qty: 12_000, weightMg: 12_000 }),
    mv({ nature: 'client_material_in', clientOwned: true, qty: 5_000, weightMg: 5_000 }),
  ];

  it('totalise tous les emplacements hors « hors stock »', () => {
    expect(materialStock(journal, 'ag925')).toEqual({ qty: 62_000, weightMg: 62_000 });
  });

  it('se limite à un emplacement', () => {
    expect(materialStock(journal, 'ag925', { locationId: WORKSHOP })).toEqual({
      qty: 52_000,
      weightMg: 52_000,
    });
    expect(materialStock(journal, 'ag925', { locationId: SHOP })).toEqual({ qty: 10_000, weightMg: 10_000 });
  });

  it('peut inclure la matière confiée par les clientes', () => {
    expect(materialStock(journal, 'ag925', { includeClientOwned: true }).qty).toBe(67_000);
  });

  it('vaut zéro pour une matière sans mouvement', () => {
    expect(materialStock(journal, 'pt950')).toEqual({ qty: 0, weightMg: 0 });
  });

  it('compte un poids nul quand il manque', () => {
    expect(
      materialStock(
        [
          mv({ materialId: 'fermoir', qty: 20, weightMg: undefined }),
          mv({
            materialId: 'fermoir',
            nature: 'consumption',
            qty: 6,
            weightMg: undefined,
            fromLocationId: WORKSHOP,
            toLocationId: OUTSIDE,
          }),
        ],
        'fermoir',
      ),
    ).toEqual({ qty: 14, weightMg: 0 });
  });
});

describe('alertes de stock', () => {
  const journal = [
    mv({ qty: 100_000, weightMg: 100_000 }),
    mv({ nature: 'transfer', qty: 60_000, weightMg: 60_000, fromLocationId: WORKSHOP, toLocationId: SHOP }),
    mv({ materialId: 'fermoir', qty: 10, weightMg: undefined }),
  ];

  it('signale les matières de l’atelier au seuil ou dessous', () => {
    const alerts = stockAlerts(
      [
        { id: 'ag925', alertThreshold: 50_000 },
        { id: 'fermoir', alertThreshold: 10 },
        { id: 'emballage', alertThreshold: 5 },
      ],
      journal,
    );
    expect(alerts).toEqual([
      { materialId: 'ag925', alertThreshold: 50_000, qty: 40_000, weightMg: 40_000 },
      { materialId: 'fermoir', alertThreshold: 10, qty: 10, weightMg: 0 },
      { materialId: 'emballage', alertThreshold: 5, qty: 0, weightMg: 0 },
    ]);
  });

  it('ignore les matières sans seuil ou au-dessus', () => {
    expect(
      stockAlerts(
        [{ id: 'ag925' }, { id: 'fermoir', alertThreshold: 9 }, { id: 'x', alertThreshold: null }],
        journal,
      ),
    ).toEqual([]);
  });
});
