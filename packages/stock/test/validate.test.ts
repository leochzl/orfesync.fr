import { describe, expect, it } from 'vitest';
import {
  OUTSIDE,
  WORKSHOP,
  reverseMovement,
  validateMovement,
  type Movement,
  type MovementNature,
} from '../src';
import { ASSAY, FOUNDRY, SHOP, mv } from './helpers';

const erreurs = (partial: Partial<Movement>) => validateMovement(mv(partial));
const piece = {
  materialId: undefined,
  pieceId: 'p1',
  qty: 1,
  metal: undefined,
  fineness: undefined,
} as const;

describe('validation d’un mouvement', () => {
  it('accepte un achat de matière complet', () => {
    expect(erreurs({})).toEqual([]);
  });

  it('exige un identifiant et une date valide', () => {
    expect(erreurs({ id: '' })).toContain('Identifiant manquant.');
    expect(erreurs({ at: 'hier' })).toContain('Date du mouvement invalide.');
  });

  it('exige une quantité entière strictement positive', () => {
    for (const qty of [0, -5, 1.5, Number.NaN]) {
      expect(erreurs({ qty })).toContain('La quantité doit être un nombre entier strictement positif.');
    }
  });

  it('exige une matière OU une pièce', () => {
    expect(erreurs({ pieceId: 'p1' })).toContain(
      'Un mouvement porte soit une matière, soit une pièce, pas les deux.',
    );
    expect(erreurs({ materialId: undefined })).toContain(
      'Un mouvement doit porter une matière ou une pièce.',
    );
  });

  it('exige deux emplacements différents', () => {
    expect(erreurs({ fromLocationId: WORKSHOP })).toContain(
      'Le départ et l’arrivée doivent être différents.',
    );
    expect(erreurs({ toLocationId: '' })).toContain('Emplacement de départ ou d’arrivée manquant.');
  });

  const entrees: MovementNature[] = ['purchase', 'purchase_individual', 'client_material_in', 'return'];
  for (const nature of entrees) {
    it(`exige qu’un mouvement « ${nature} » vienne de hors stock`, () => {
      const e = erreurs({ nature, counterpartyId: 'c1', fromLocationId: SHOP });
      expect(e.some((x) => x.startsWith('Une entrée'))).toBe(true);
    });
  }

  it('exige qu’une production vienne de hors stock et crée des pièces', () => {
    expect(erreurs({ ...piece, nature: 'production' })).toEqual([]);
    expect(erreurs({ nature: 'production' })).toContain('Une production crée des pièces.');
    expect(
      erreurs({ ...piece, nature: 'production', fromLocationId: SHOP }).some((x) =>
        x.startsWith('Une entrée'),
      ),
    ).toBe(true);
  });

  const sorties: MovementNature[] = ['sale', 'consumption', 'melt_in', 'melt_loss', 'client_material_out'];
  for (const nature of sorties) {
    it(`exige qu’un mouvement « ${nature} » aille vers hors stock`, () => {
      expect(erreurs({ nature, fromLocationId: WORKSHOP, toLocationId: OUTSIDE })).toEqual([]);
      const e = erreurs({ nature, fromLocationId: WORKSHOP, toLocationId: SHOP });
      expect(e.some((x) => x.startsWith('Une sortie'))).toBe(true);
    });
  }

  it('exige qu’une consommation ou une sortie de fonte porte sur une matière', () => {
    expect(
      erreurs({ ...piece, nature: 'consumption', fromLocationId: WORKSHOP, toLocationId: OUTSIDE }),
    ).toContain('Une consommation ou une sortie de fonte porte sur une matière.');
  });

  it('garde transferts, fontes et garantie entre emplacements de l’atelier', () => {
    expect(erreurs({ nature: 'melt_out', fromLocationId: OUTSIDE, toLocationId: WORKSHOP })).toEqual([]);
    expect(erreurs({ nature: 'transfer', fromLocationId: WORKSHOP, toLocationId: FOUNDRY })).toEqual([]);
    expect(erreurs({ ...piece, nature: 'assay_out', fromLocationId: WORKSHOP, toLocationId: ASSAY })).toEqual(
      [],
    );
    expect(
      erreurs({ ...piece, nature: 'transfer', fromLocationId: WORKSHOP, toLocationId: OUTSIDE })[0],
    ).toMatch(/^Un transfert/);
  });

  it('exige qu’un ajustement touche hors stock d’un seul côté', () => {
    expect(
      erreurs({ nature: 'adjustment', fromLocationId: WORKSHOP, toLocationId: OUTSIDE, note: 'écart' }),
    ).toEqual([]);
    expect(erreurs({ nature: 'adjustment' })).toEqual([]);
    expect(erreurs({ nature: 'adjustment', fromLocationId: WORKSHOP, toLocationId: SHOP })[0]).toMatch(
      /^Un ajustement/,
    );
  });

  it('applique les règles de sens au mouvement d’origine pour un contre-mouvement', () => {
    const achat = mv({ id: 'a1' });
    expect(validateMovement(reverseMovement(achat, { id: 'r1', at: '2026-12-02T00:00:00Z' }))).toEqual([]);
    const vente = mv({ ...piece, nature: 'sale', fromLocationId: SHOP, toLocationId: OUTSIDE });
    expect(validateMovement(reverseMovement(vente, { id: 'r2', at: '2026-12-02T00:00:00Z' }))).toEqual([]);
  });

  it('exige le titre pour un métal précieux, pas pour la fantaisie', () => {
    expect(erreurs({ fineness: undefined })).toContain('Titre (‰) obligatoire pour un métal précieux.');
    expect(erreurs({ metal: 'brass', fineness: undefined })).toEqual([]);
  });

  it('contrôle les bornes du titre', () => {
    for (const fineness of [-1, 1001, 92.5]) {
      expect(erreurs({ fineness })).toContain('Le titre doit être un entier entre 0 et 1000 ‰.');
    }
  });

  it('exige poids et prix en entiers positifs', () => {
    expect(erreurs({ weightMg: -1 })).toContain(
      'Le poids doit être un nombre entier de milligrammes, positif ou nul.',
    );
    expect(erreurs({ weightMg: 1.5 })).toHaveLength(1);
    expect(erreurs({ totalPriceCents: 12.5 })).toContain(
      'Le prix doit être un nombre entier de centimes, positif ou nul.',
    );
    expect(erreurs({ totalPriceCents: 0 })).toEqual([]);
  });

  it('exige l’identité du vendeur pour un achat à un particulier', () => {
    expect(erreurs({ nature: 'purchase_individual' })).toEqual([
      'Un achat à un particulier exige l’identité du vendeur.',
    ]);
    expect(erreurs({ nature: 'purchase_individual', counterpartyId: 'vendeuse-1' })).toEqual([]);
  });
});
