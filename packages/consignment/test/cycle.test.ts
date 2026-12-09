import { describe, expect, it } from 'vitest';
import {
  addPieces,
  canCancelDeclaration,
  consignmentState,
  dueSoon,
  nextNumber,
  reconcileReturn,
  settlementLines,
  settlementTotalCents,
  transition,
  type ConsignedPiece,
  type Consignment,
  type SaleDeclaration,
} from '../src';

/** Atelier fictif « Atelier Lune » et boutique fictive « La Grande Ourse ». */
const p = (n: number, pub: number): ConsignedPiece => ({ pieceId: `pc${n}`, ref: `LUN-26-00${n}`, pricePublicCents: pub, priceProCents: Math.round(pub / 2) });

describe('cycle complet d’un dépôt-vente (commission 40 %)', () => {
  it('préparation → signature → avenant → ventes portail → retour → règlement', () => {
    // 1. Préparation (brouillon) : numéro, 3 pièces.
    const number = nextNumber('D', ['D-2026-001', 'D-2026-002'], 2026);
    expect(number).toBe('D-2026-003');
    let c: Consignment = {
      id: 'dep-3',
      number,
      shopId: 'grande-ourse',
      locationId: 'loc-grande-ourse',
      startDate: '2026-09-01',
      dueDate: '2026-11-30',
      terms: { mode: 'commission', ratePct: 40 },
      status: 'draft',
      pieces: [],
    };
    c = addPieces(c, [p(1, 9_000), p(2, 12_000), p(3, 6_500)], '2026-08-30');
    expect(c.pieces.every((x) => x.addendum === 0)).toBe(true);

    // 2. Signature.
    c = transition(c, 'active');
    expect(consignmentState(c, [], [], [], '2026-09-01')).toMatchObject({ valuePublicCents: 27_500, valueNetCents: 16_500, dueCents: 0, daysToDue: 90 });

    // 3. Avenant de réassort : 2 pièces.
    c = addPieces(c, [p(4, 15_000), p(5, 4_900)], '2026-10-01');
    expect(c.pieces.filter((x) => x.addendum === 1).map((x) => x.pieceId)).toEqual(['pc4', 'pc5']);

    // 4. Deux ventes déclarées au portail ; la seconde est annulée par la boutique dans les 24 h.
    const declarations: SaleDeclaration[] = [
      { pieceId: 'pc2', at: '2026-10-12T15:00:00Z', source: 'portal' },
      { pieceId: 'pc4', at: '2026-10-20T11:00:00Z', source: 'portal' },
    ];
    const now = '2026-10-21T09:30:00Z';
    expect(canCancelDeclaration(declarations[1]!, now)).toBe(true);
    expect(canCancelDeclaration(declarations[0]!, now)).toBe(false);
    declarations[1] = { ...declarations[1]!, cancelledAt: now };

    const during = consignmentState(c, declarations, [], [], '2026-11-20');
    expect(during.sold.map((x) => x.pieceId)).toEqual(['pc2']);
    expect(during.dueCents).toBe(7_200);
    expect(dueSoon([c], '2026-11-20').map((x) => x.id)).toEqual(['dep-3']);

    // 5. Retour : pc1, pc4, pc5 scannés (par référence ou id), pc3 manque, un bijou d'un autre dépôt scanné par erreur.
    c = transition(c, 'returning');
    const rec = reconcileReturn(c, ['LUN-26-001', 'pc4', 'lun-26-005', 'LUN-26-099'], declarations);
    expect(rec).toEqual({ returned: ['pc1', 'pc4', 'pc5'], sold: ['pc2'], missing: ['pc3'], unexpected: ['LUN-26-099'], conflicts: [] });

    const after = consignmentState(c, declarations, rec.returned, rec.missing, '2026-12-01');
    expect(after.onDeposit).toEqual([]);
    expect(after.missing.map((x) => x.pieceId)).toEqual(['pc3']);
    expect(after.daysToDue).toBe(-1);

    // 6. Règlement : facture des vendues au prix net (public − 40 %).
    const soldPieces = c.pieces.filter((x) => rec.sold.includes(x.pieceId));
    const lines = settlementLines(soldPieces, c.terms, c.number);
    expect(lines).toEqual([{ label: 'LUN-26-002 — dépôt n° D-2026-003', nature: 'sale', qty: 1, unitPriceCents: 7_200, pieceId: 'pc2' }]);
    expect(settlementTotalCents(lines)).toBe(after.dueCents);

    c = transition(c, 'closed');
    expect(() => addPieces(c, [p(6, 1_000)], '2026-12-02')).toThrow();
    expect(dueSoon([c], '2026-12-01')).toEqual([]);
  });
});
