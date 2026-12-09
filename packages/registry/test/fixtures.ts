import type { Movement } from '@orfesync/stock';
import type { CounterpartySnapshot } from '../src';

export const fournisseur: CounterpartySnapshot = { kind: 'supplier', name: 'Métaux Fictifs SARL', address: '1 rue du Fil, 13001 Marseille' };
export const particuliere: CounterpartySnapshot = {
  kind: 'individual',
  name: 'Claire Exemple',
  address: '2 rue des Lilas, 13005 Marseille',
  idDocument: { type: "Carte nationale d'identité", number: 'X12345678', issuedBy: 'Préfecture 13', issuedAt: '2020-05-01' },
};
export const garantie: CounterpartySnapshot = { kind: 'assay_office', name: 'Bureau de garantie' };
export const anonyme: CounterpartySnapshot = { kind: 'anonymous', name: 'Vente au détail' };

let n = 0;
export function mvt(over: Partial<Movement>): Movement {
  n++;
  return {
    id: `m${n}`,
    at: '2026-03-01T10:00:00.000Z',
    nature: 'purchase',
    qty: 1,
    weightMg: 10_000,
    metal: 'ag',
    fineness: 925,
    fromLocationId: 'outside',
    toLocationId: 'workshop',
    ...over,
  };
}
