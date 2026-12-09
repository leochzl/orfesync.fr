import { describe, expect, it } from 'vitest';
import {
  OUTSIDE,
  WORKSHOP,
  activeMovements,
  compareAt,
  isReversed,
  movementsFor,
  reverseMovement,
  sortMovements,
} from '../src';
import { SHOP, mv } from './helpers';

describe('contre-mouvement', () => {
  const achat = mv({
    id: 'a1',
    qty: 1_000_000,
    weightMg: 1_000_000,
    totalPriceCents: 120_000,
    counterpartyId: 'fournisseur',
  });

  it('inverse départ et arrivée et garde quantité, poids et prix', () => {
    const r = reverseMovement(achat, { id: 'r1', at: '2026-12-02T09:00:00Z' });
    expect(r).toMatchObject({
      id: 'r1',
      at: '2026-12-02T09:00:00Z',
      nature: 'purchase',
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
      qty: 1_000_000,
      weightMg: 1_000_000,
      totalPriceCents: 120_000,
      counterpartyId: 'fournisseur',
      reverses: 'a1',
      note: 'Annulation de a1',
    });
  });

  it('ne modifie pas le mouvement d’origine', () => {
    const copie = { ...achat };
    reverseMovement(achat, {
      id: 'r1',
      at: '2026-12-02T09:00:00Z',
      note: 'Erreur de saisie : 100 g et non 1 kg',
    });
    expect(achat).toEqual(copie);
  });

  it('accepte une note de motif', () => {
    expect(reverseMovement(achat, { id: 'r1', at: '2026-12-02', note: 'Erreur de pesée' }).note).toBe(
      'Erreur de pesée',
    );
  });

  it('refuse d’annuler un contre-mouvement', () => {
    const r = reverseMovement(achat, { id: 'r1', at: '2026-12-02' });
    expect(() => reverseMovement(r, { id: 'r2', at: '2026-12-03' })).toThrow(/contre-mouvement/);
  });

  it('repère un mouvement annulé', () => {
    const r = reverseMovement(achat, { id: 'r1', at: '2026-12-02' });
    expect(isReversed([achat, r], 'a1')).toBe(true);
    expect(isReversed([achat, r], 'r1')).toBe(false);
    expect(isReversed([achat], 'a1')).toBe(false);
  });
});

describe('mouvements effectifs', () => {
  const a = mv({ id: 'a' });
  const b = mv({ id: 'b' });
  const ra = reverseMovement(a, { id: 'ra', at: '2026-12-05T00:00:00Z' });

  it('masque le mouvement annulé et son contre-mouvement', () => {
    expect(activeMovements([a, b, ra]).map((m) => m.id)).toEqual(['b']);
  });

  it('garde un contre-mouvement dont l’original est hors de la liste', () => {
    expect(activeMovements([b, ra]).map((m) => m.id)).toEqual(['b', 'ra']);
  });
});

describe('tri et filtre du journal', () => {
  it('compare des horodatages ISO chronologiquement', () => {
    expect(compareAt('2026-12-01T10:00:00+02:00', '2026-12-01T09:00:00Z')).toBeLessThan(0);
    expect(compareAt('b', 'a')).toBe(1);
    expect(compareAt('a', 'b')).toBe(-1);
    expect(compareAt('x', 'x')).toBe(0);
  });

  it('trie par date puis par ordre d’apparition', () => {
    const m1 = mv({ id: '1', at: '2026-12-03T00:00:00Z' });
    const m2 = mv({ id: '2', at: '2026-12-01T00:00:00Z' });
    const m3 = mv({ id: '3', at: '2026-12-03T00:00:00Z' });
    expect(sortMovements([m1, m2, m3]).map((m) => m.id)).toEqual(['2', '1', '3']);
  });

  const journal = [
    mv({
      id: 'f',
      at: '2026-12-10T08:00:00Z',
      pieceId: 'p1',
      materialId: undefined,
      nature: 'transfer',
      qty: 1,
      fromLocationId: WORKSHOP,
      toLocationId: SHOP,
    }),
    mv({ id: 'c', at: '2026-11-30T23:59:00Z' }),
    mv({ id: 'd', at: '2026-12-09T23:30:00Z', materialId: 'au750' }),
    mv({
      id: 'e',
      at: '2026-12-01T00:00:00Z',
      pieceId: 'p1',
      materialId: undefined,
      nature: 'production',
      qty: 1,
    }),
  ];

  it('filtre par matière, pièce et emplacement', () => {
    expect(movementsFor(journal, { materialId: 'ag925' }).map((m) => m.id)).toEqual(['c']);
    expect(movementsFor(journal, { pieceId: 'p1' }).map((m) => m.id)).toEqual(['e', 'f']);
    expect(movementsFor(journal, { locationId: SHOP }).map((m) => m.id)).toEqual(['f']);
    expect(movementsFor(journal, { locationId: WORKSHOP }).map((m) => m.id)).toEqual(['c', 'e', 'd', 'f']);
  });

  it('filtre par période, bornes incluses (une date couvre la journée)', () => {
    expect(movementsFor(journal, { from: '2026-12-01', to: '2026-12-09' }).map((m) => m.id)).toEqual([
      'e',
      'd',
    ]);
    expect(movementsFor(journal, { from: '2026-12-09T23:30:00Z' }).map((m) => m.id)).toEqual(['d', 'f']);
    expect(movementsFor(journal, {}).map((m) => m.id)).toEqual(['c', 'e', 'd', 'f']);
  });
});
