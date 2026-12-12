import { describe, expect, it } from 'vitest';
import {
  OUTSIDE,
  WORKSHOP,
  missingMovement,
  pieceFoundMovements,
  pieceLocation,
  pieceQty,
  pieceStatus,
  validateMovement,
  type Movement,
} from '../src';
import { LOCATIONS, SHOP, mv } from './helpers';

const piece = (partial: Partial<Movement>): Movement =>
  mv({ materialId: undefined, metal: undefined, fineness: undefined, weightMg: undefined, pieceId: 'p1', qty: 1, ...partial });

const creee = piece({ id: 'prod', at: '2026-12-01T10:00:00Z', nature: 'production' });
const manquante = (from = WORKSHOP, partial: Partial<Movement> = {}) =>
  piece({ id: 'miss', at: '2026-12-05T10:00:00Z', nature: 'adjustment', fromLocationId: from, toLocationId: OUTSIDE, docType: 'inventory', docId: 'inv1', ...partial });

let n = 0;
const newId = () => `f${++n}`;
const AT = '2026-12-10T09:00:00.000Z';

describe('pièce manquante', () => {
  it('repère la sortie « manquante » en vigueur', () => {
    expect(missingMovement([creee], 'p1')).toBeUndefined();
    expect(missingMovement([creee, manquante()], 'p1')?.id).toBe('miss');
    const vente = piece({ at: '2026-12-06T10:00:00Z', nature: 'sale', fromLocationId: WORKSHOP, toLocationId: OUTSIDE });
    expect(missingMovement([creee, vente], 'p1')).toBeUndefined();
  });
});

describe('pièce retrouvée', () => {
  it('annule la sortie par contre-mouvement : la pièce revient à l’atelier', () => {
    const journal = [creee, manquante()];
    const out = pieceFoundMovements(journal, 'p1', { at: AT, toLocationId: WORKSHOP, reason: 'dans le tiroir', newId });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ reverses: 'miss', fromLocationId: OUTSIDE, toLocationId: WORKSHOP, nature: 'adjustment', note: 'Retrouvée — dans le tiroir', at: AT });
    expect(out.flatMap(validateMovement)).toEqual([]);
    const after = [...journal, ...out];
    expect(pieceStatus(after, 'p1', LOCATIONS)).toBe('workshop');
    expect(pieceQty(after, 'p1')).toBe(1);
    expect(missingMovement(after, 'p1')).toBeUndefined();
  });

  it('retrouvée ailleurs : contre-mouvement puis transfert vers l’emplacement choisi', () => {
    const depot = piece({ at: '2026-12-02T10:00:00Z', nature: 'transfer', fromLocationId: WORKSHOP, toLocationId: SHOP });
    const journal = [creee, depot, manquante(SHOP, { totalPriceCents: 0, counterpartyId: 'x' })];
    const out = pieceFoundMovements(journal, 'p1', { at: AT, toLocationId: WORKSHOP, newId });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ reverses: 'miss', toLocationId: SHOP, note: 'Retrouvée' });
    expect(out[1]).toMatchObject({ nature: 'transfer', fromLocationId: SHOP, toLocationId: WORKSHOP, at: '2026-12-10T09:00:00.001Z' });
    expect(out[1]!.reverses).toBeUndefined();
    expect(out[1]!.counterpartyId).toBeUndefined();
    expect(out.flatMap(validateMovement)).toEqual([]);
    const after = [...journal, ...out];
    expect(pieceLocation(after, 'p1')).toBe(WORKSHOP);
    expect(pieceStatus(after, 'p1', LOCATIONS)).toBe('workshop');
  });

  it('retrouve une série pour le nombre d’exemplaires sortis', () => {
    const serie = piece({ id: 'prod', at: '2026-12-01T10:00:00Z', nature: 'production', qty: 5 });
    const journal = [serie, manquante(WORKSHOP, { qty: 3 })];
    expect(pieceQty(journal, 'p1')).toBe(2);
    const out = pieceFoundMovements(journal, 'p1', { at: AT, toLocationId: WORKSHOP, newId });
    expect(pieceQty([...journal, ...out], 'p1')).toBe(5);
  });

  it('accepte une sortie « perdue » saisie à la main et un horodatage illisible', () => {
    const perdue = piece({ id: 'lost', at: '2026-12-05T10:00:00Z', nature: 'adjustment', fromLocationId: SHOP, toLocationId: OUTSIDE, note: 'Perdue au déménagement' });
    const out = pieceFoundMovements([creee, perdue], 'p1', { at: 'plus tard', toLocationId: WORKSHOP, newId });
    expect(out[1]!.at).toBe('plus tard');
  });

  it('refuse une pièce qui n’est pas manquante ou un emplacement « hors stock »', () => {
    expect(() => pieceFoundMovements([creee], 'p1', { at: AT, toLocationId: WORKSHOP, newId })).toThrow(/pas enregistrée comme manquante/);
    expect(() => pieceFoundMovements([creee, manquante()], 'p1', { at: AT, toLocationId: OUTSIDE, newId })).toThrow(/emplacement/);
    expect(() => pieceFoundMovements([creee, manquante()], 'p1', { at: AT, toLocationId: '', newId })).toThrow(/emplacement/);
  });

  it('une pièce retrouvée puis de nouveau manquante peut être retrouvée encore', () => {
    const journal = [creee, manquante()];
    const first = pieceFoundMovements(journal, 'p1', { at: AT, toLocationId: WORKSHOP, newId });
    const again = piece({ id: 'miss2', at: '2026-12-11T10:00:00Z', nature: 'adjustment', fromLocationId: WORKSHOP, toLocationId: OUTSIDE, docType: 'inventory' });
    const all = [...journal, ...first, again];
    expect(pieceStatus(all, 'p1', LOCATIONS)).toBe('missing');
    const second = pieceFoundMovements(all, 'p1', { at: '2026-12-12T10:00:00Z', toLocationId: WORKSHOP, newId });
    expect(second[0]!.reverses).toBe('miss2');
    expect(pieceStatus([...all, ...second], 'p1', LOCATIONS)).toBe('workshop');
  });
});
