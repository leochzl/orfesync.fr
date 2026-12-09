import { describe, expect, it } from 'vitest';
import { invoiceTotals, kindSign, lineTotalCents, lineVatRatePct, signedTotal } from '../src';
import type { Invoice } from '../src';
import { atelierAssujetti, atelierMicro, avoirMiseATaille, factureMixte } from './fixtures';

describe('totaux de ligne', () => {
  it('multiplie quantité et prix unitaire, arrondi au centime', () => {
    expect(lineTotalCents({ qty: 2, unitPriceCents: 1_250 })).toBe(2_500);
    expect(lineTotalCents({ qty: 1.5, unitPriceCents: 333 })).toBe(500);
    expect(lineTotalCents({ qty: -1, unitPriceCents: 333 })).toBe(-333);
  });

  it('ignore le taux de TVA en franchise et applique 20 % par défaut si assujetti', () => {
    expect(lineVatRatePct({ vatRatePct: 20 }, atelierMicro)).toBe(0);
    expect(lineVatRatePct({}, atelierAssujetti)).toBe(20);
    expect(lineVatRatePct({ vatRatePct: 5.5 }, atelierAssujetti)).toBe(5.5);
  });
});

describe('facture mixte vente + prestation en franchise de TVA', () => {
  it('sépare ventes et prestations sans TVA', () => {
    const t = invoiceTotals(factureMixte, atelierMicro);
    expect(t.htCents).toBe(24_000);
    expect(t.vatCents).toBe(0);
    expect(t.ttcCents).toBe(24_000);
    expect(t.bySale).toEqual({ htCents: 18_000, vatCents: 0, ttcCents: 18_000 });
    expect(t.byService).toEqual({ htCents: 6_000, vatCents: 0, ttcCents: 6_000 });
    expect(t.vatByRate).toEqual([{ ratePct: 0, baseCents: 24_000, vatCents: 0 }]);
  });
});

describe('facture assujettie à la TVA', () => {
  const inv: Invoice = {
    ...factureMixte,
    lines: [
      { label: 'Collier', nature: 'sale', qty: 1, unitPriceCents: 10_000 },
      { label: 'Réparation', nature: 'service', qty: 1, unitPriceCents: 5_000, vatRatePct: 20 },
      { label: 'Livre', nature: 'sale', qty: 1, unitPriceCents: 1_000, vatRatePct: 5.5 },
    ],
  };

  it('calcule la TVA par taux et la ventile par nature', () => {
    const t = invoiceTotals(inv, atelierAssujetti);
    expect(t.htCents).toBe(16_000);
    expect(t.vatCents).toBe(3_055);
    expect(t.ttcCents).toBe(19_055);
    expect(t.vatByRate).toEqual([
      { ratePct: 20, baseCents: 15_000, vatCents: 3_000 },
      { ratePct: 5.5, baseCents: 1_000, vatCents: 55 },
    ]);
    expect(t.bySale).toEqual({ htCents: 11_000, vatCents: 2_055, ttcCents: 13_055 });
    expect(t.byService).toEqual({ htCents: 5_000, vatCents: 1_000, ttcCents: 6_000 });
  });

  it('arrondit la TVA au centime le plus proche', () => {
    const t = invoiceTotals({ lines: [{ label: 'x', nature: 'sale', qty: 1, unitPriceCents: 333, vatRatePct: 5.5 }] }, atelierAssujetti);
    expect(t.vatCents).toBe(18);
  });
});

describe('avoir et totaux comptables signés', () => {
  it('donne des montants négatifs pour un avoir', () => {
    const t = signedTotal(avoirMiseATaille, atelierMicro);
    expect(t.ttcCents).toBe(-3_500);
    expect(t.byService.htCents).toBe(-3_500);
    expect(t.bySale.htCents).toBe(0);
    expect(t.vatByRate[0]).toEqual({ ratePct: 0, baseCents: -3_500, vatCents: 0 });
  });

  it('garde les montants positifs pour une facture et nuls pour un devis', () => {
    expect(signedTotal(factureMixte, atelierMicro).ttcCents).toBe(24_000);
    const devis = signedTotal({ ...factureMixte, kind: 'quote' }, atelierMicro);
    expect(devis.ttcCents).toBe(0);
    expect(devis.bySale.ttcCents).toBe(0);
  });

  it('associe un signe à chaque type de document', () => {
    expect(kindSign('invoice')).toBe(1);
    expect(kindSign('deposit')).toBe(1);
    expect(kindSign('credit_note')).toBe(-1);
    expect(kindSign('quote')).toBe(0);
  });
});
