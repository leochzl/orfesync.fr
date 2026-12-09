import { OUTSIDE, WORKSHOP, type Location, type Movement } from '../src';

let seq = 0;

/** Fabrique un mouvement valide par défaut (achat de matière, hors stock → atelier). */
export function mv(partial: Partial<Movement> = {}): Movement {
  seq += 1;
  return {
    id: `m${seq}`,
    at: `2026-12-01T10:00:${String(seq % 60).padStart(2, '0')}Z`,
    nature: 'purchase',
    materialId: 'ag925',
    qty: 1_000,
    weightMg: 1_000,
    metal: 'ag',
    fineness: 925,
    fromLocationId: OUTSIDE,
    toLocationId: WORKSHOP,
    ...partial,
  };
}

export const SHOP = 'shop-marseille';
export const FAIR = 'fair-noel';
export const CLIENT = 'client-lea';
export const ASSAY = 'assay-paris';
export const FOUNDRY = 'foundry';

export const LOCATIONS: Location[] = [
  { id: WORKSHOP, kind: 'workshop', name: 'Atelier', active: true },
  { id: SHOP, kind: 'shop', name: 'Boutique du Panier', active: true },
  { id: FAIR, kind: 'fair', name: 'Marché de Noël', active: true },
  { id: CLIENT, kind: 'client', name: 'Léa', active: true },
  { id: ASSAY, kind: 'assay_office', name: 'Bureau de garantie', active: true },
  { id: FOUNDRY, kind: 'foundry', name: 'Fonte', active: true },
  { id: OUTSIDE, kind: 'outside', name: 'Hors stock', active: true },
];
