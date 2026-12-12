import { describe, expect, it } from 'vitest';
import { OUTSIDE, WORKSHOP } from '@orfesync/stock';
import { batchDraftProgress, inPeriod, isDormant, lastMovementByMaterial, meltDraftProgress, movementDirection, periodRange, purchaseMissing, purchaseWeightMg } from '@/lib/domain/atelier-views';

describe('périodes', () => {
  const now = new Date(2026, 0, 15); // 15 janvier 2026
  it('bornes des mois et années, à cheval sur l’année', () => {
    expect(periodRange('mois', now)).toEqual({ from: '2026-01-01', to: '2026-02-01' });
    expect(periodRange('mois-prec', now)).toEqual({ from: '2025-12-01', to: '2026-01-01' });
    expect(periodRange('3mois', now)).toEqual({ from: '2025-11-01', to: '2026-02-01' });
    expect(periodRange('annee-prec', now)).toEqual({ from: '2025-01-01', to: '2026-01-01' });
    expect(periodRange('tout', now)).toEqual({});
    expect(periodRange('n’importe quoi', now)).toEqual({});
  });
  it('inPeriod : borne haute exclue', () => {
    const r = periodRange('mois', now);
    expect(inPeriod('2026-01-01T08:00:00.000Z', r)).toBe(true);
    expect(inPeriod('2026-01-31T23:00:00.000Z', r)).toBe(true);
    expect(inPeriod('2026-02-01T00:00:00.000Z', r)).toBe(false);
    expect(inPeriod('2025-12-31T10:00:00.000Z', r)).toBe(false);
    expect(inPeriod('2001-01-01', {})).toBe(true);
  });
});

describe('matières', () => {
  it('dernier mouvement par matière en un passage', () => {
    const map = lastMovementByMaterial([
      { materialId: 'a', at: '2026-01-02' },
      { materialId: 'a', at: '2026-03-01' },
      { materialId: 'b', at: '2025-05-01' },
      { at: '2026-06-01' },
    ]);
    expect(map.get('a')).toBe('2026-03-01');
    expect(map.get('b')).toBe('2025-05-01');
    expect(map.size).toBe(2);
  });
  it('dormante : en stock et sans mouvement depuis 6 mois', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    expect(isDormant('2026-01-01T00:00:00Z', 1000, now)).toBe(true);
    expect(isDormant('2026-10-01T00:00:00Z', 1000, now)).toBe(false);
    expect(isDormant('2020-01-01T00:00:00Z', 0, now)).toBe(false);
    expect(isDormant(undefined, 5, now)).toBe(true);
  });
  it('sens d’un mouvement', () => {
    expect(movementDirection({ nature: 'purchase', fromLocationId: OUTSIDE, toLocationId: WORKSHOP })).toBe('in');
    expect(movementDirection({ nature: 'melt_in', fromLocationId: WORKSHOP, toLocationId: OUTSIDE })).toBe('out');
    expect(movementDirection({ nature: 'transfer', fromLocationId: WORKSHOP, toLocationId: 'boutique' })).toBe('internal');
    expect(movementDirection({ nature: 'adjustment', fromLocationId: OUTSIDE, toLocationId: WORKSHOP })).toBe('correction');
    expect(movementDirection({ nature: 'purchase', fromLocationId: WORKSHOP, toLocationId: OUTSIDE, reverses: 'x' })).toBe('correction');
  });
});

describe('achats', () => {
  const line = { designation: 'Bague', materialId: 'm', metal: 'au' as const, fineness: 750, weightMg: 3200, qty: 3200, priceCents: 5000 };
  it('photos manquantes : particulier ou cliente, métal précieux, non annulé', () => {
    expect(purchaseMissing({ kind: 'individual', lines: [line], photoBlobIds: [] })).toBe('photos');
    expect(purchaseMissing({ kind: 'client_material', lines: [line] })).toBe('photos');
    expect(purchaseMissing({ kind: 'individual', lines: [line], photoBlobIds: ['p'] })).toBeNull();
    expect(purchaseMissing({ kind: 'supplier', lines: [line], photoBlobIds: [] })).toBeNull();
    expect(purchaseMissing({ kind: 'individual', lines: [line], photoBlobIds: [], cancelledAt: '2026-01-01' })).toBeNull();
    expect(purchaseMissing({ kind: 'individual', lines: [{ ...line, metal: 'brass' }], photoBlobIds: [] })).toBeNull();
  });
  it('poids total', () => {
    expect(purchaseWeightMg({ lines: [line, { ...line, weightMg: undefined }, { ...line, weightMg: 800 }] })).toBe(4000);
  });
});

describe('avance des brouillons', () => {
  it('fonte', () => {
    expect(meltDraftProgress({ inputs: [] })).toEqual({ done: 0, total: 4, next: 'ajouter les entrées' });
    expect(meltDraftProgress({ inputs: [{ materialId: 'm', metal: 'ag', fineness: 925, weightMg: 0 }] }).next).toBe('peser les entrées');
    const ready = meltDraftProgress({ inputs: [{ materialId: 'm', metal: 'ag', fineness: 925, weightMg: 1000 }], output: { materialId: '', metal: 'ag', fineness: 925, weightMg: 980 } });
    expect(ready).toEqual({ done: 4, total: 4, next: undefined });
  });
  it('fabrication', () => {
    expect(batchDraftProgress({ modelId: 'x', lines: [{ variantId: 'v', qty: 2 }], materialsUsed: [], laborMinutes: 0 })).toEqual({ done: 2, total: 4, next: 'peser la matière' });
    expect(batchDraftProgress({ lines: [], materialsUsed: [], laborMinutes: 30 }).done).toBe(1);
  });
});
