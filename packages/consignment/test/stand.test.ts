import { describe, expect, it } from 'vitest';
import { ME, splitFees, splitProrata, standStatement, standSummary, workshopShareBp, type StandSale } from '../src';

const lea = { id: 'lea' };
const nina = { id: 'nina' };

describe('splitProrata', () => {
  it('somme exacte, reste aux lignes les plus chères', () => {
    expect(splitProrata([1000, 3000], 3600)).toEqual([900, 2700]);
    const parts = splitProrata([100, 100, 101], 200);
    expect(parts.reduce((s, p) => s + p, 0)).toBe(200);
    expect(parts).toEqual([66, 66, 68]);
    expect(splitProrata([500, 500], 333)).toEqual([167, 166]);
  });
  it('cas limites', () => {
    expect(splitProrata([], 100)).toEqual([]);
    expect(splitProrata([0, 0], 50)).toEqual([50, 0]);
    expect(splitProrata([200, 300], 0)).toEqual([0, 0]);
  });
});

describe('workshopShareBp', () => {
  it('reste à l’atelier, refus au-delà de 100 %', () => {
    expect(workshopShareBp([{ id: 'a', shareBp: 3000 }, { id: 'b', shareBp: 2000 }])).toEqual({ bp: 5000 });
    expect(workshopShareBp([{ id: 'a' }])).toEqual({ bp: 10_000 });
    const r = workshopShareBp([{ id: 'a', shareBp: 7000 }, { id: 'b', shareBp: 4000 }]);
    expect('error' in r && r.error).toMatch(/dépassent 100/);
  });
});

describe('splitFees', () => {
  const fees = [
    { label: 'Emplacement', amountCents: 18_000 },
    { label: 'Électricité', amountCents: 1_001 },
    { label: 'Repas', amountCents: 2_500, mine: true },
    { label: 'Nappe', amountCents: 3_000, paidBy: 'lea' },
  ];
  it('parts égales : reste d’arrondi à l’atelier, frais propres non partagés, avances notées', () => {
    const r = splitFees({ fees, partners: [lea, nina], split: 'equal' });
    expect(r.sharedCents).toBe(22_001);
    expect(r.share).toEqual({ me: 7_335, lea: 7_333, nina: 7_333 });
    expect(r.mineCents).toBe(2_500);
    expect(r.advanced).toEqual({ lea: 3_000, nina: 0 });
    expect(r.workshopCostCents).toBe(9_835);
  });
  it('au prorata des ventes', () => {
    const r = splitFees({ fees: [{ label: 'Stand', amountCents: 10_000 }], partners: [lea, nina], split: 'prorata', salesByCreator: { [ME]: 60_000, lea: 30_000, nina: 10_000 } });
    expect(r.share).toEqual({ me: 6_000, lea: 3_000, nina: 1_000 });
  });
  it('au prorata sans aucune vente : parts égales', () => {
    const r = splitFees({ fees: [{ label: 'Stand', amountCents: 9_000 }], partners: [lea, nina], split: 'prorata' });
    expect(r.share).toEqual({ me: 3_000, lea: 3_000, nina: 3_000 });
  });
  it('parts fixes, le reste à l’atelier ; refus si > 100 %', () => {
    const r = splitFees({ fees: [{ label: 'Stand', amountCents: 10_000 }], partners: [{ id: 'lea', shareBp: 2500 }], split: 'fixed' });
    expect(r.share).toEqual({ me: 7_500, lea: 2_500 });
    expect(() => splitFees({ fees: [], partners: [{ id: 'lea', shareBp: 12000 }], split: 'fixed' })).toThrow(/100 %/);
  });
  it('avance d’un inconnu ou de l’atelier ignorée', () => {
    const r = splitFees({ fees: [{ label: 'X', amountCents: 100, paidBy: 'zoe' }, { label: 'Y', amountCents: 100, paidBy: ME }], partners: [lea], split: 'equal' });
    expect(r.advanced).toEqual({ lea: 0 });
  });
});

describe('standStatement', () => {
  const sales: StandSale[] = [
    { creator: 'lea', netCents: 18_000, method: 'cash' },
    { creator: 'lea', netCents: 98_000, method: 'card' },
    { creator: 'lea', netCents: 8_000, method: 'transfer' },
    { creator: ME, netCents: 50_000, method: 'card' },
    { creator: 'nina', netCents: 4_000, method: 'card' },
  ];
  it('ventes, frais de carte, part des frais, avance, espèces remises', () => {
    const fees = splitFees({ fees: [{ label: 'Stand', amountCents: 19_000 }, { label: 'Nappe', amountCents: 4_000, paidBy: 'lea' }], partners: [lea, nina], split: "equal" });
    const r = standStatement({ partner: { id: 'lea', cardFeeBp: 175 }, sales, fees, cashHandedCents: 18_000 });
    expect(r.salesCents).toBe(124_000);
    expect(r.count).toBe(3);
    expect(r.byMethod).toEqual({ cash: 18_000, card: 98_000, transfer: 8_000 });
    expect(r.cardFeeCents).toBe(1_715);
    expect(r.feeShareCents).toBe(7_666);
    expect(r.advancedCents).toBe(4_000);
    expect(r.netCents).toBe(124_000 - 1_715 - 7_666 + 4_000 - 18_000);
  });
  it('commission de l’atelier ; net négatif si la partenaire doit', () => {
    const fees = splitFees({ fees: [{ label: 'Stand', amountCents: 30_000 }], partners: [nina], split: 'equal' });
    const r = standStatement({ partner: { id: 'nina', commissionBp: 1000 }, sales, fees });
    expect(r.commissionCents).toBe(400);
    expect(r.cashHandedCents).toBe(0);
    expect(r.netCents).toBe(4_000 - 400 - 15_000);
  });
  it('partenaire sans vente ni frais', () => {
    const r = standStatement({ partner: { id: 'zoe' }, sales: [], fees: splitFees({ fees: [], partners: [], split: 'equal' }), cashHandedCents: -5 });
    expect(r).toMatchObject({ salesCents: 0, count: 0, feeShareCents: 0, advancedCents: 0, cashHandedCents: 0, netCents: 0 });
  });
});

describe('standSummary', () => {
  it('total, panier moyen, par créatrice (créatrices sans vente listées)', () => {
    const r = standSummary([
      { creator: ME, netCents: 3_000, method: 'card' },
      { creator: ME, netCents: 5_000, method: 'cash' },
      { creator: 'lea', netCents: 4_001, method: 'card' },
    ], [ME, 'lea', 'nina']);
    expect(r.totalCents).toBe(12_001);
    expect(r.count).toBe(3);
    expect(r.averageCents).toBe(4_000);
    expect(r.byCreator).toEqual({ me: { count: 2, revenueCents: 8_000, averageCents: 4_000 }, lea: { count: 1, revenueCents: 4_001, averageCents: 4_001 }, nina: { count: 0, revenueCents: 0, averageCents: 0 } });
    expect(standSummary([]).averageCents).toBe(0);
  });
});
