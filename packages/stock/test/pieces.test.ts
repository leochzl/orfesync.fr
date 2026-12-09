import { describe, expect, it } from 'vitest';
import {
  OUTSIDE,
  WORKSHOP,
  isMissingAdjustment,
  pieceLocation,
  pieceQty,
  pieceStatus,
  reverseMovement,
  type Movement,
} from '../src';
import { ASSAY, CLIENT, FAIR, FOUNDRY, LOCATIONS, SHOP, mv } from './helpers';

const piece = (partial: Partial<Movement>): Movement =>
  mv({
    materialId: undefined,
    metal: undefined,
    fineness: undefined,
    weightMg: undefined,
    pieceId: 'p1',
    qty: 1,
    ...partial,
  });

const creee = piece({ id: 'prod', at: '2026-12-01T10:00:00Z', nature: 'production' });
const vers = (to: string, at: string, partial: Partial<Movement> = {}) =>
  piece({ at, nature: 'transfer', fromLocationId: WORKSHOP, toLocationId: to, ...partial });

describe('emplacement d’une pièce', () => {
  it('est inconnu sans mouvement', () => {
    expect(pieceLocation([], 'p1')).toBeUndefined();
    expect(pieceStatus([], 'p1', LOCATIONS)).toBe('unknown');
  });

  it('suit le dernier mouvement par date, quel que soit l’ordre du journal', () => {
    const depot = vers(SHOP, '2026-12-03T10:00:00Z');
    expect(pieceLocation([depot, creee], 'p1')).toBe(SHOP);
  });

  it('départage deux mouvements à la même date par l’ordre d’apparition', () => {
    const a = vers(SHOP, '2026-12-03T10:00:00Z');
    const b = piece({
      at: '2026-12-03T10:00:00Z',
      nature: 'transfer',
      fromLocationId: SHOP,
      toLocationId: FAIR,
    });
    expect(pieceLocation([creee, a, b], 'p1')).toBe(FAIR);
  });

  it('revient à l’emplacement d’avant quand le dernier mouvement est annulé', () => {
    const depot = vers(SHOP, '2026-12-03T10:00:00Z');
    const annul = reverseMovement(depot, { id: 'x', at: '2026-12-02T00:00:00Z' }); // même daté avant
    expect(pieceLocation([creee, depot, annul], 'p1')).toBe(WORKSHOP);
  });

  it('ignore les autres pièces', () => {
    expect(pieceLocation([creee, piece({ pieceId: 'p2', nature: 'production' })], 'p3')).toBeUndefined();
  });
});

describe('statut d’une pièce', () => {
  const cas: [string, string, string][] = [
    ['atelier', WORKSHOP, 'workshop'],
    ['dépôt en boutique', SHOP, 'consigned'],
    ['salon', FAIR, 'fair'],
    ['chez une cliente', CLIENT, 'client'],
    ['à la garantie', ASSAY, 'assay'],
    ['à la fonte', FOUNDRY, 'unknown'],
  ];
  for (const [label, loc, statut] of cas) {
    it(`déduit « ${statut} » pour ${label}`, () => {
      const journal = loc === WORKSHOP ? [creee] : [creee, vers(loc, '2026-12-02T00:00:00Z')];
      expect(pieceStatus(journal, 'p1', LOCATIONS)).toBe(statut);
    });
  }

  it('reconnaît l’atelier même absent de la liste des emplacements', () => {
    expect(pieceStatus([creee], 'p1', [])).toBe('workshop');
  });

  it('renvoie « unknown » pour un emplacement inconnu', () => {
    expect(pieceStatus([creee, vers('ailleurs', '2026-12-02T00:00:00Z')], 'p1', LOCATIONS)).toBe('unknown');
  });

  it('marque « sold » une pièce vendue', () => {
    const vente = piece({
      at: '2026-12-04T00:00:00Z',
      nature: 'sale',
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
    });
    expect(pieceStatus([creee, vente], 'p1', LOCATIONS)).toBe('sold');
  });

  it('marque « missing » une pièce sortie par un inventaire', () => {
    const ecart = piece({
      at: '2026-12-04T00:00:00Z',
      nature: 'adjustment',
      fromLocationId: SHOP,
      toLocationId: OUTSIDE,
      docType: 'inventory',
      docId: 'inv-1',
    });
    expect(pieceStatus([creee, ecart], 'p1', LOCATIONS)).toBe('missing');
  });

  it('marque « missing » selon la note (missing, manquant, perdu, vol)', () => {
    for (const note of ['missing', 'Manquante au retour du salon', '  perdue', 'Vol sur le stand']) {
      const ecart = piece({
        at: '2026-12-04T00:00:00Z',
        nature: 'adjustment',
        fromLocationId: FAIR,
        toLocationId: OUTSIDE,
        note,
      });
      expect(pieceStatus([creee, ecart], 'p1', LOCATIONS)).toBe('missing');
    }
  });

  it('ne déclare pas manquante une pièce sortie pour un autre motif', () => {
    const casse = piece({
      at: '2026-12-04T00:00:00Z',
      nature: 'adjustment',
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
      note: 'Cassée',
    });
    expect(pieceStatus([creee, casse], 'p1', LOCATIONS)).toBe('unknown');
    const sansNote = piece({
      at: '2026-12-04T00:00:00Z',
      nature: 'adjustment',
      fromLocationId: WORKSHOP,
      toLocationId: OUTSIDE,
    });
    expect(isMissingAdjustment(sansNote)).toBe(false);
  });

  it('ne qualifie de manquant qu’un ajustement vers « hors stock »', () => {
    expect(
      isMissingAdjustment(
        piece({ nature: 'sale', toLocationId: OUTSIDE, fromLocationId: WORKSHOP, note: 'missing' }),
      ),
    ).toBe(false);
    expect(isMissingAdjustment(piece({ nature: 'adjustment', note: 'missing' }))).toBe(false); // retrouvée : outside → atelier
  });

  it('remet la pièce en stock quand la vente est annulée', () => {
    const vente = piece({
      id: 'v',
      at: '2026-12-04T00:00:00Z',
      nature: 'sale',
      fromLocationId: SHOP,
      toLocationId: OUTSIDE,
    });
    const depot = vers(SHOP, '2026-12-02T00:00:00Z');
    const annul = reverseMovement(vente, { id: 'va', at: '2026-12-05T00:00:00Z' });
    expect(pieceStatus([creee, depot, vente, annul], 'p1', LOCATIONS)).toBe('consigned');
  });
});

describe('quantité d’une série', () => {
  const serie = (partial: Partial<Movement>) => piece({ pieceId: 'boucles-laiton', ...partial });
  const journal = [
    serie({ nature: 'production', qty: 30 }),
    serie({ nature: 'transfer', qty: 12, fromLocationId: WORKSHOP, toLocationId: FAIR }),
    serie({ nature: 'sale', qty: 7, fromLocationId: FAIR, toLocationId: OUTSIDE }),
    serie({ nature: 'transfer', qty: 5, fromLocationId: FAIR, toLocationId: WORKSHOP }),
  ];

  it('compte le total en stock', () => {
    expect(pieceQty(journal, 'boucles-laiton')).toBe(23);
  });

  it('compte par emplacement', () => {
    expect(pieceQty(journal, 'boucles-laiton', WORKSHOP)).toBe(23);
    expect(pieceQty(journal, 'boucles-laiton', FAIR)).toBe(0);
    expect(pieceQty(journal, 'autre')).toBe(0);
  });
});
