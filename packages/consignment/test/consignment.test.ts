import { describe, expect, it } from 'vitest';
import {
  STATUS_LABELS,
  addPieces,
  canCancelDeclaration,
  canRestoreDraft,
  canTransition,
  consignmentState,
  daysBetween,
  dueSoon,
  netPriceCents,
  nextStatus,
  reconcileReturn,
  restoreDraft,
  settlementLines,
  settlementTotalCents,
  transition,
  type ConsignmentStatus,
  type SaleDeclaration,
} from '../src';
import { depot, piece } from './fixtures';

const vente = (pieceId: string, at = '2026-10-01T10:00:00Z', extra: Partial<SaleDeclaration> = {}): SaleDeclaration => ({
  pieceId,
  at,
  source: 'portal',
  ...extra,
});

describe('netPriceCents', () => {
  it('commission : prix public × (1 − taux)', () => {
    expect(netPriceCents(piece(1, 10_000), { mode: 'commission', ratePct: 40 })).toBe(6_000);
    expect(netPriceCents(piece(1, 10_000), { mode: 'commission', ratePct: 0 })).toBe(10_000);
    expect(netPriceCents(piece(1, 10_000), { mode: 'commission', ratePct: 100 })).toBe(0);
  });
  it('arrondi au centime le plus proche', () => {
    expect(netPriceCents(piece(1, 9_999), { mode: 'commission', ratePct: 35 })).toBe(6_499); // 6 499,35
    expect(netPriceCents(piece(1, 4_999), { mode: 'commission', ratePct: 37.5 })).toBe(3_124); // 3 124,375
    expect(netPriceCents(piece(1, 1_001), { mode: 'commission', ratePct: 50 })).toBe(501); // 500,5 → 501
    expect(netPriceCents(piece(1, 3_333), { mode: 'commission', ratePct: 33 })).toBe(2_233); // 2 233,11
  });
  it('wholesale : prix pro', () => {
    expect(netPriceCents(piece(1, 10_000, 4_200), { mode: 'wholesale' })).toBe(4_200);
  });
  it('taux invalide refusé', () => {
    expect(() => netPriceCents(piece(1), { mode: 'commission', ratePct: 120 })).toThrow(/invalide/);
    expect(() => netPriceCents(piece(1), { mode: 'commission', ratePct: -1 })).toThrow();
    expect(() => netPriceCents(piece(1), { mode: 'commission', ratePct: Number.NaN })).toThrow();
  });
});

describe('consignmentState', () => {
  it('répartit les pièces et calcule valeurs, dû et échéance', () => {
    const s = consignmentState(
      depot(),
      [vente('p1'), vente('p2', '2026-10-02T10:00:00Z', { cancelledAt: '2026-10-02T12:00:00Z' }), vente('p-autre')],
      [],
      [],
      '2026-11-20',
    );
    expect(s.sold.map((p) => p.pieceId)).toEqual(['p1']);
    expect(s.onDeposit.map((p) => p.pieceId)).toEqual(['p2', 'p3']);
    expect(s.valuePublicCents).toBe(20_000);
    expect(s.valueNetCents).toBe(12_000);
    expect(s.dueCents).toBe(6_000);
    expect(s.daysToDue).toBe(10);
    expect(s.sold[0]).toEqual(piece(1)); // sans addedAt / addendum
  });
  it('revenue > vendue > manquante ; échéance dépassée négative', () => {
    const s = consignmentState(depot(), [vente('p1'), vente('p2')], ['p1'], ['p3', 'p2'], '2026-12-09');
    expect(s.returned.map((p) => p.pieceId)).toEqual(['p1']);
    expect(s.sold.map((p) => p.pieceId)).toEqual(['p2']);
    expect(s.missing.map((p) => p.pieceId)).toEqual(['p3']);
    expect(s.onDeposit).toEqual([]);
    expect(s.valuePublicCents).toBe(0);
    expect(s.daysToDue).toBe(-9);
  });
});

describe('reconcileReturn', () => {
  const c = depot({ pieces: [1, 2, 3, 4, 5].map((n) => ({ ...piece(n), addedAt: '2026-09-01', addendum: 0 })) });
  it('revenues, vendues déclarées, manquantes, inattendues, conflits', () => {
    const r = reconcileReturn(
      c,
      ['p1', 'atl-26-0002 ', 'ATL-26-0002', 'ATL-26-0004', 'INCONNU-1', 'inconnu-1', ''],
      [vente('p3'), vente('p4'), vente('p5', 'x', { cancelledAt: 'y' })],
    );
    expect(r).toEqual({
      returned: ['p1', 'p2', 'p4'],
      sold: ['p3'],
      missing: ['p5'],
      unexpected: ['INCONNU-1'],
      conflicts: ['p4'],
    });
  });
  it('rien scanné, rien déclaré : tout manque', () => {
    expect(reconcileReturn(c, [], [])).toMatchObject({ returned: [], sold: [], missing: ['p1', 'p2', 'p3', 'p4', 'p5'] });
  });
});

describe('canCancelDeclaration', () => {
  const d = vente('p1', '2026-10-01T10:00:00Z');
  it('possible pendant 24 h, bornes comprises', () => {
    expect(canCancelDeclaration(d, '2026-10-01T10:00:00Z')).toBe(true);
    expect(canCancelDeclaration(d, '2026-10-02T10:00:00Z')).toBe(true);
    expect(canCancelDeclaration(d, '2026-10-02T10:00:01Z')).toBe(false);
  });
  it('délai paramétrable ; déjà annulée ; dates illisibles', () => {
    expect(canCancelDeclaration(d, '2026-10-03T09:00:00Z', 48)).toBe(true);
    expect(canCancelDeclaration({ ...d, cancelledAt: '2026-10-01T11:00:00Z' }, '2026-10-01T12:00:00Z')).toBe(false);
    expect(canCancelDeclaration(d, 'demain')).toBe(false);
  });
});

describe('settlementLines', () => {
  it('une ligne par pièce vendue, au prix net, libellé normalisé', () => {
    const lines = settlementLines([piece(1, 12_000), { ...piece(2, 8_000), weightMg: 3_200, fineness: 925 }], { mode: 'commission', ratePct: 40 }, 'D-2026-001');
    expect(lines).toEqual([
      { label: 'ATL-26-0001 — dépôt n° D-2026-001', nature: 'sale', qty: 1, unitPriceCents: 7_200, pieceId: 'p1' },
      { label: 'ATL-26-0002 — dépôt n° D-2026-001', nature: 'sale', qty: 1, unitPriceCents: 4_800, pieceId: 'p2', weightMg: 3_200, fineness: 925 },
    ]);
    expect(settlementTotalCents(lines)).toBe(12_000);
  });
  it('mode prix pro', () => {
    expect(settlementLines([piece(1, 12_000, 5_500)], { mode: 'wholesale' }, 'D-2026-002')[0]!.unitPriceCents).toBe(5_500);
  });
});

describe('addPieces', () => {
  it('dépôt en cours : avenant incrémenté, original intact', () => {
    const c = depot();
    const c2 = addPieces(c, [piece(4)], '2026-10-10');
    expect(c2.pieces).toHaveLength(4);
    expect(c2.pieces[3]).toEqual({ ...piece(4), addedAt: '2026-10-10', addendum: 1 });
    expect(c.pieces).toHaveLength(3);
    const c3 = addPieces(c2, [piece(5), piece(6)], '2026-11-01');
    expect(c3.pieces.slice(4).map((p) => p.addendum)).toEqual([2, 2]);
  });
  it('brouillon : les pièces rejoignent le bon initial', () => {
    const c = addPieces(depot({ status: 'draft', pieces: [] }), [piece(1)], '2026-08-30');
    expect(c.pieces[0]!.addendum).toBe(0);
  });
  it('refuse doublons, liste vide et dépôts non modifiables', () => {
    expect(() => addPieces(depot(), [piece(1)], 'x')).toThrow(/déjà dans le dépôt/);
    expect(() => addPieces(depot(), [{ ...piece(9), ref: 'atl-26-0001' }], 'x')).toThrow(/déjà/);
    expect(() => addPieces(depot(), [piece(9), piece(9)], 'x')).toThrow(/déjà/);
    expect(() => addPieces(depot(), [], 'x')).toThrow(/Aucune/);
    for (const status of ['closed', 'cancelled', 'returning'] as ConsignmentStatus[]) {
      expect(() => addPieces(depot({ status }), [piece(9)], 'x')).toThrow(/impossible/);
    }
  });
});

describe('transitions', () => {
  it('cycle normal et annulation', () => {
    expect(canTransition('draft', 'active')).toBe(true);
    expect(canTransition('active', 'returning')).toBe(true);
    expect(canTransition('returning', 'closed')).toBe(true);
    expect(canTransition('draft', 'cancelled')).toBe(true);
    expect(canTransition('active', 'cancelled')).toBe(true);
    expect(canTransition('returning', 'cancelled')).toBe(false);
    expect(canTransition('closed', 'active')).toBe(false);
    expect(canTransition('draft', 'closed')).toBe(false);
  });
  it('nextStatus', () => {
    expect(nextStatus('draft')).toBe('active');
    expect(nextStatus('active')).toBe('returning');
    expect(nextStatus('returning')).toBe('closed');
    expect(nextStatus('closed')).toBeNull();
    expect(nextStatus('cancelled')).toBeNull();
  });
  it('transition renvoie un nouveau dépôt ou refuse', () => {
    expect(transition(depot({ status: 'draft' }), 'active').status).toBe('active');
    expect(() => transition(depot({ status: 'closed' }), 'active')).toThrow(/« Clos » → « En cours » interdit/);
    expect(STATUS_LABELS.returning).toBe('Retour en cours');
  });
});

describe('rétablir un brouillon annulé', () => {
  it('brouillon annulé jamais remis : redevient brouillon, tel quel', () => {
    const cancelled = transition(depot({ status: 'draft' }), 'cancelled');
    expect(canRestoreDraft(cancelled, 0)).toBe(true);
    const back = restoreDraft(cancelled, 0);
    expect(back.status).toBe('draft');
    expect(back.pieces).toEqual(cancelled.pieces);
    expect(back.dueDate).toBe(cancelled.dueDate);
    expect(cancelled.status).toBe('cancelled');
  });
  it('refusé si le dépôt a été signé, a des mouvements ou n’est pas annulé', () => {
    const cancelled = depot({ status: 'cancelled' });
    expect(canRestoreDraft({ ...cancelled, signature: { signedAt: '2026-09-01T10:00:00Z' } }, 0)).toBe(false);
    expect(canRestoreDraft(cancelled, 2)).toBe(false);
    expect(canRestoreDraft(depot({ status: 'closed' }), 0)).toBe(false);
    expect(canRestoreDraft(depot({ status: 'draft' }), 0)).toBe(false);
    expect(() => restoreDraft(cancelled, 1)).toThrow(/seul un brouillon annulé/);
  });
});

describe('dueSoon et dates', () => {
  it('dépôts en cours à échéance sous 14 j (dépassés compris), triés', () => {
    const list = [
      depot({ id: 'a', dueDate: '2026-12-30' }),
      depot({ id: 'b', dueDate: '2026-12-20' }),
      depot({ id: 'c', dueDate: '2026-12-01' }),
      depot({ id: 'd', dueDate: '2026-12-23' }),
      depot({ id: 'e', dueDate: '2026-12-10', status: 'closed' }),
    ];
    expect(dueSoon(list, '2026-12-09').map((c) => c.id)).toEqual(['c', 'b', 'd']);
    expect(dueSoon(list, '2026-12-09', 30).map((c) => c.id)).toEqual(['c', 'b', 'd', 'a']);
  });
  it('daysBetween accepte des dates ISO et refuse le reste', () => {
    expect(daysBetween('2026-03-28', '2026-03-30T23:00:00Z')).toBe(2); // passage à l'heure d'été sans effet
    expect(() => daysBetween('hier', '2026-01-01')).toThrow(/invalide/);
  });
});
