import { describe, expect, it } from 'vitest';
import {
  PARAMS_DISCLAIMER, URSSAF_PARAMS, acreParamsFor, periodsFor, posSaleSplit, revenueByNature, urssafDeclaration, urssafParamsAt,
} from '../src';
import type { Invoice } from '../src';
import { atelierAssujetti, avoirMiseATaille, factureMixte, factureReparation, ticketSalon } from './fixtures';

const T1 = { from: '2026-01-01', to: '2026-03-31' };
const factures = [factureMixte, factureReparation, avoirMiseATaille];

describe('chiffre d\'affaires par nature', () => {
  it('ventile un paiement partiel au prorata des lignes ventes / prestations', () => {
    // 120 € encaissés sur 240 € (180 € vente + 60 € prestations) → 90 € / 30 €
    expect(revenueByNature([factureMixte], T1.from, T1.to)).toEqual({ salesCents: 9_000, servicesCents: 3_000, totalCents: 12_000 });
  });

  it('compte les encaissements de la période seulement', () => {
    expect(revenueByNature([factureMixte], '2026-01-01', '2026-01-31').totalCents).toBe(0);
  });

  it('retranche le remboursement d\'un avoir', () => {
    expect(revenueByNature(factures, T1.from, T1.to)).toEqual({ salesCents: 9_000, servicesCents: 7_500, totalCents: 16_500 });
  });

  it('en comptabilité d\'engagement, compte factures et avoirs émis, hors acomptes et brouillons', () => {
    const acompte: Invoice = { ...factureReparation, id: 'dep', kind: 'deposit' };
    const brouillon: Invoice = { ...factureReparation, id: 'dr', status: 'draft' };
    const { issuedAt: _x, ...sansDate } = factureReparation;
    const r = revenueByNature([...factures, acompte, brouillon, sansDate], T1.from, T1.to, 'accrual');
    expect(r).toEqual({ salesCents: 18_000, servicesCents: 6_000 + 8_000 - 3_500, totalCents: 28_500 });
  });

  it('retient le CA hors taxes si l\'atelier est assujetti', () => {
    const payee: Invoice = { ...factureMixte, payments: [{ at: '2026-02-01', amountCents: 28_800, method: 'card' }] };
    expect(revenueByNature([payee], T1.from, T1.to, 'cash', { workshop: atelierAssujetti })).toEqual({
      salesCents: 18_000, servicesCents: 6_000, totalCents: 24_000,
    });
  });

  it('ajoute les tickets de salon non facturés et ignore les documents à zéro et les devis', () => {
    const facturé = { ...ticketSalon, id: 'pos-2', invoiceId: 'inv-9' };
    const vide: Invoice = { ...factureMixte, lines: [] };
    const devis: Invoice = { ...factureMixte, kind: 'quote' };
    const r = revenueByNature([vide, devis], T1.from, T1.to, 'cash', { posSales: [ticketSalon, facturé] });
    expect(r).toEqual({ salesCents: 9_000, servicesCents: 0, totalCents: 9_000 });
  });

  it('ramène un ticket TTC au HT si assujetti', () => {
    expect(posSaleSplit({ ...ticketSalon, lines: [{ priceCents: 12_000 }] }, atelierAssujetti).ht.sale).toBe(10_000);
    expect(posSaleSplit({ ...ticketSalon, lines: [{ priceCents: 12_000, nature: 'service' }] }).ht.service).toBe(12_000);
  });
});

describe('déclaration URSSAF trimestrielle', () => {
  it('sépare ventes et prestations et estime les cotisations (versement libératoire, artisan)', () => {
    const d = urssafDeclaration(factures, T1, { liberatoire: true });
    expect(d.salesCents).toBe(9_000);
    expect(d.servicesCents).toBe(7_500);
    expect(d.toDeclare).toEqual({ salesEuros: 90, servicesEuros: 75 });
    // 12,3 % × 90 € ; 21,2 % × 75 € ; CFP 0,3 % × 165 € ; VL 1 % × 90 € + 1,7 % × 75 €
    expect(d.contributionsCents).toEqual({ sales: 1_107, services: 1_590, cfp: 50, liberatoire: 218 });
    expect(d.totalCents).toBe(2_965);
    expect(d.rates).toMatchObject({ salesPct: 12.3, servicesPct: 21.2, cfpPct: 0.3, liberatoireSalesPct: 1, liberatoireServicesPct: 1.7, acreReductionPct: 0 });
    expect(d.warnings[0]).toBe(PARAMS_DISCLAIMER);
  });

  it('sans versement libératoire, commerçant : pas d\'impôt, CFP à 0,1 %', () => {
    const d = urssafDeclaration(factures, T1, { liberatoire: false, cfpCategory: 'commercant' });
    expect(d.contributionsCents.liberatoire).toBe(0);
    expect(d.contributionsCents.cfp).toBe(17);
  });

  it('applique l\'ACRE aux seules cotisations sociales', () => {
    const d = urssafDeclaration(factures, T1, { liberatoire: true, acre: true });
    expect(d.rates.acreReductionPct).toBe(50);
    expect(d.rates.salesPct).toBe(6.15);
    expect(d.contributionsCents).toEqual({ sales: 554, services: 795, cfp: 50, liberatoire: 218 });
    expect(d.warnings.some((w) => w.includes('date de début d\'activité non fournie'))).toBe(true);
  });

  it('choisit le taux ACRE selon la date de début d\'activité', () => {
    expect(acreParamsFor('2026-08-01').reductionPct).toBe(25);
    expect(acreParamsFor('2025-03-01').reductionPct).toBe(50);
    const d = urssafDeclaration(factures, T1, { liberatoire: false, acre: true, acreActivityStart: '2026-07-15' });
    expect(d.rates.acreReductionPct).toBe(25);
  });

  it('avertit pour un CA négatif et pour une période postérieure aux paramètres connus', () => {
    const d = urssafDeclaration([avoirMiseATaille], { from: '2027-01-01', to: '2027-03-31' }, { liberatoire: false });
    expect(d.warnings.some((w) => w.includes('postérieure'))).toBe(true);
    const n = urssafDeclaration([avoirMiseATaille], T1, { liberatoire: false });
    expect(n.servicesCents).toBe(-3_500);
    expect(n.warnings.some((w) => w.includes('négatif'))).toBe(true);
  });

  it('choisit le jeu de paramètres en vigueur', () => {
    expect(urssafParamsAt('2026-02-01')).toBe(URSSAF_PARAMS[0]);
    expect(urssafParamsAt('2020-01-01')).toBe(URSSAF_PARAMS[0]);
    const custom = [URSSAF_PARAMS[0]!, { ...URSSAF_PARAMS[0]!, validFrom: '2026-02-15', salesPct: 13 }];
    expect(urssafParamsAt('2026-03-01', custom).salesPct).toBe(13);
  });
});

describe('périodes de déclaration', () => {
  it('découpe l\'année en trimestres avec date limite à la fin du mois suivant', () => {
    const q = periodsFor(2026, 'quarterly');
    expect(q).toHaveLength(4);
    expect(q[0]).toEqual({ label: 'T1 2026', from: '2026-01-01', to: '2026-03-31', deadline: '2026-04-30' });
    expect(q[3]).toEqual({ label: 'T4 2026', from: '2026-10-01', to: '2026-12-31', deadline: '2027-01-31' });
  });

  it('découpe l\'année en mois (années bissextiles comprises)', () => {
    const m = periodsFor(2028, 'monthly');
    expect(m).toHaveLength(12);
    expect(m[1]).toEqual({ label: 'février 2028', from: '2028-02-01', to: '2028-02-29', deadline: '2028-03-31' });
    expect(m[0]?.deadline).toBe('2028-02-29');
    expect(m[11]?.deadline).toBe('2029-01-31');
  });
});
