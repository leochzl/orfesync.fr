import {
  batchCost,
  buyBackPriceCents,
  computePrice,
  meltResult,
  valueAtMarketCents,
  type MetalLot,
} from '@orfesync/metals';
import { describe, expect, it } from 'vitest';
import {
  OUTSIDE,
  WORKSHOP,
  activeMovements,
  inventoryDiff,
  isReversed,
  materialStock,
  movementsFor,
  pieceLocation,
  pieceStatus,
  reverseMovement,
  stockAlerts,
  stockByLocation,
  stockKey,
  validateMovement,
  type Movement,
} from '../src';
import { FOUNDRY, LOCATIONS, SHOP } from './helpers';

/**
 * Scénario de l'atelier pilote (données fictives) : une journée type, du rachat d'or à la vente en boutique.
 */
describe('scénario de l’atelier pilote', () => {
  const journal: Movement[] = [];
  const ecrire = (m: Movement) => {
    expect(validateMovement(m)).toEqual([]);
    journal.push(m);
  };

  const debris: MetalLot = { metal: 'au', fineness: 750, weightMg: 12_000 };
  const lingot: MetalLot = { metal: 'au', fineness: 750, weightMg: 11_640 };
  const piecesTL = ['TL-01', 'TL-02', 'TL-03', 'TL-04', 'TL-05', 'TL-06'];

  it('1. achète 12 g d’or 750 à une particulière, au prix suggéré', () => {
    const prix = buyBackPriceCents(debris, 9_500, 80);
    expect(prix).toBe(68_400);
    ecrire({
      id: 'achat-or',
      at: '2026-12-01T09:00:00Z',
      nature: 'purchase_individual',
      materialId: 'or750-debris',
      qty: 12_000,
      weightMg: 12_000,
      metal: 'au',
      fineness: 750,
      fromLocationId: OUTSIDE,
      toLocationId: WORKSHOP,
      counterpartyId: 'vendeuse-1',
      totalPriceCents: prix,
      payment: { method: 'transfer' },
      docType: 'purchase',
      docId: 'ACH-2026-001',
    });
    expect(materialStock(journal, 'or750-debris', { locationId: WORKSHOP })).toEqual({
      qty: 12_000,
      weightMg: 12_000,
    });
    expect(valueAtMarketCents(debris, { au: 9_500 })).toBe(85_500);
  });

  it('2. fond les débris : 3 % de perte au feu, sans alerte', () => {
    const r = meltResult([debris], lingot);
    expect(r.lossMg).toBe(360);
    expect(r.lossPct).toBe(3);
    expect(r.warning).toBeUndefined();

    const fonte = { metal: 'au' as const, fineness: 750, docType: 'melt' as const, docId: 'FONTE-001' };
    // La fonte consomme les débris et produit un lingot (docs/3_DB_SCHEMA.md §2.4) ; la perte reste sur le lot.
    ecrire({
      ...fonte,
      id: 'fonte-in',
      at: '2026-12-01T14:00:00Z',
      nature: 'melt_in',
      materialId: 'or750-debris',
      qty: 12_000,
      weightMg: 12_000,
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
    });
    ecrire({
      ...fonte,
      id: 'fonte-out',
      at: '2026-12-01T15:00:00Z',
      nature: 'melt_out',
      materialId: 'or750-lingot',
      qty: 11_640,
      weightMg: 11_640,
      fromLocationId: OUTSIDE,
      toLocationId: WORKSHOP,
    });

    expect(materialStock(journal, 'or750-debris')).toEqual({ qty: 0, weightMg: 0 });
    expect(materialStock(journal, 'or750-lingot', { locationId: WORKSHOP })).toEqual({
      qty: 11_640,
      weightMg: 11_640,
    });
    expect([...stockByLocation(journal).keys()].some((k) => k.endsWith(`::${FOUNDRY}`))).toBe(false);
  });

  it('3. corrige une entrée d’argent mal saisie par contre-mouvement', () => {
    const erreur: Movement = {
      id: 'achat-ag-erreur',
      at: '2026-12-02T09:00:00Z',
      nature: 'purchase',
      materialId: 'ag925-fil',
      qty: 1_000_000,
      weightMg: 1_000_000,
      metal: 'ag',
      fineness: 925,
      fromLocationId: OUTSIDE,
      toLocationId: WORKSHOP,
      counterpartyId: 'fournisseur-1',
      totalPriceCents: 120_000,
    };
    ecrire(erreur);
    ecrire(
      reverseMovement(erreur, {
        id: 'achat-ag-annul',
        at: '2026-12-02T09:05:00Z',
        note: 'Saisi 1 kg au lieu de 100 g',
      }),
    );
    ecrire({
      ...erreur,
      id: 'achat-ag',
      at: '2026-12-02T09:06:00Z',
      qty: 100_000,
      weightMg: 100_000,
      totalPriceCents: 12_000,
    });

    expect(isReversed(journal, 'achat-ag-erreur')).toBe(true);
    expect(materialStock(journal, 'ag925-fil')).toEqual({ qty: 100_000, weightMg: 100_000 });
    expect(activeMovements(movementsFor(journal, { materialId: 'ag925-fil' })).map((m) => m.id)).toEqual([
      'achat-ag',
    ]);
    expect(movementsFor(journal, { materialId: 'ag925-fil' })).toHaveLength(3); // le journal garde tout
  });

  it('4. consomme 38 g d’argent 925 pour un lot de 6 « triples liens »', () => {
    const cout = batchCost({
      lines: [
        { kind: 'metal', weightMg: 38_000, costPerGramCents: 120 },
        { kind: 'unit', qty: 6, unitCostCents: 250 },
      ],
      laborMinutes: 180,
      hourlyRateCents: 3_500,
      units: 6,
    });
    expect(cout.perUnitCents).toBe(2_760);
    expect(computePrice(cout.perUnitCents, { coefPro: 2, coefPublic: 2.5, rounding: 'nine' })).toEqual({
      proCents: 5_520,
      publicCents: 6_900,
    });

    ecrire({
      id: 'conso-ag',
      at: '2026-12-03T10:00:00Z',
      nature: 'consumption',
      materialId: 'ag925-fil',
      qty: 38_000,
      weightMg: 38_000,
      metal: 'ag',
      fineness: 925,
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
      docType: 'production',
      docId: 'LOT-001',
    });
    for (const p of piecesTL) {
      ecrire({
        id: `prod-${p}`,
        at: '2026-12-03T10:00:00Z',
        nature: 'production',
        pieceId: p,
        qty: 1,
        weightMg: 6_300,
        metal: 'ag',
        fineness: 925,
        fromLocationId: OUTSIDE,
        toLocationId: WORKSHOP,
        docType: 'production',
        docId: 'LOT-001',
      });
    }

    expect(materialStock(journal, 'ag925-fil', { locationId: WORKSHOP })).toEqual({
      qty: 62_000,
      weightMg: 62_000,
    });
    expect(stockAlerts([{ id: 'ag925-fil', alertThreshold: 50_000 }], journal)).toEqual([]);
    expect(piecesTL.map((p) => pieceStatus(journal, p, LOCATIONS))).toEqual(piecesTL.map(() => 'workshop'));
  });

  it('5. dépose une pièce en boutique puis la vend', () => {
    ecrire({
      id: 'depot-TL-01',
      at: '2026-12-04T09:00:00Z',
      nature: 'transfer',
      pieceId: 'TL-01',
      qty: 1,
      fromLocationId: WORKSHOP,
      toLocationId: SHOP,
      docType: 'consignment',
      docId: 'DEP-001',
    });
    expect(pieceLocation(journal, 'TL-01')).toBe(SHOP);
    expect(pieceStatus(journal, 'TL-01', LOCATIONS)).toBe('consigned');

    ecrire({
      id: 'vente-TL-01',
      at: '2026-12-08T16:00:00Z',
      nature: 'sale',
      pieceId: 'TL-01',
      qty: 1,
      weightMg: 6_300,
      metal: 'ag',
      fineness: 925,
      fromLocationId: SHOP,
      toLocationId: OUTSIDE,
      totalPriceCents: 6_900,
      docType: 'consignment',
      docId: 'DEP-001',
    });
    expect(pieceLocation(journal, 'TL-01')).toBe(OUTSIDE);
    expect(pieceStatus(journal, 'TL-01', LOCATIONS)).toBe('sold');
    expect(pieceStatus(journal, 'TL-02', LOCATIONS)).toBe('workshop');
  });

  it('6. fait l’inventaire de l’atelier et retrouve le stock juste', () => {
    const attendues = piecesTL.filter((p) => pieceLocation(journal, p) === WORKSHOP);
    expect(inventoryDiff(attendues, ['TL-02', 'TL-03', 'TL-04', 'TL-05'])).toEqual({
      found: ['TL-02', 'TL-03', 'TL-04', 'TL-05'],
      missing: ['TL-06'],
      unexpected: [],
    });
    ecrire({
      id: 'inv-TL-06',
      at: '2026-12-09T18:00:00Z',
      nature: 'adjustment',
      pieceId: 'TL-06',
      qty: 1,
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
      docType: 'inventory',
      docId: 'INV-001',
      note: 'Manquante à l’inventaire',
    });
    expect(pieceStatus(journal, 'TL-06', LOCATIONS)).toBe('missing');

    const stock = stockByLocation(journal);
    expect(stock.get(stockKey('ag925-fil', WORKSHOP))).toEqual({ qty: 62_000, weightMg: 62_000 });
    expect(stock.get(stockKey('or750-lingot', WORKSHOP))).toEqual({ qty: 11_640, weightMg: 11_640 });
  });
});
