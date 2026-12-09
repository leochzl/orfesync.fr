import { describe, expect, it } from 'vitest';
import { balanceCents, paidCents, paymentStatus, reminderSchedule } from '../src';
import type { Invoice } from '../src';
import { atelierAssujetti, factureMixte, factureReparation } from './fixtures';

describe('paiements', () => {
  it('additionne les paiements et calcule le reste dû', () => {
    expect(paidCents(factureMixte)).toBe(12_000);
    expect(balanceCents(factureMixte)).toBe(12_000);
    expect(balanceCents(factureReparation)).toBe(0);
  });

  it('tient compte de la TVA si l\'atelier est assujetti', () => {
    expect(balanceCents(factureMixte, { workshop: atelierAssujetti })).toBe(28_800 - 12_000);
  });

  it('déduit les factures d\'acompte rattachées', () => {
    const acompte: Invoice = {
      id: 'dep-1', kind: 'deposit', series: 'A', status: 'paid', payments: [{ at: '2026-01-02', amountCents: 7_000, method: 'transfer' }],
      lines: [{ label: 'Acompte 30 % sur commande', nature: 'sale', qty: 1, unitPriceCents: 7_000 }],
    };
    const autre: Invoice = { ...acompte, id: 'dep-2' };
    const solde: Invoice = { ...factureMixte, payments: [], depositIds: ['dep-1'] };
    expect(balanceCents(solde, { deposits: [acompte, autre] })).toBe(17_000);
    expect(balanceCents(solde, { deposits: [{ ...acompte, status: 'cancelled' }] })).toBe(24_000);
  });

  it('donne l\'état de paiement à une date', () => {
    expect(paymentStatus(factureMixte, '2026-01-20')).toBe('partial');
    expect(paymentStatus(factureMixte, '2026-02-15')).toBe('overdue');
    expect(paymentStatus({ ...factureMixte, payments: [] }, '2026-01-20')).toBe('unpaid');
    expect(paymentStatus(factureReparation, '2026-06-01')).toBe('paid');
    expect(paymentStatus({ ...factureMixte, kind: 'quote' }, '2026-06-01')).toBe('unpaid');
  });

  it('ne met jamais en retard un brouillon ou une facture sans échéance', () => {
    expect(paymentStatus({ ...factureMixte, status: 'draft' }, '2026-06-01')).toBe('partial');
    const { dueAt: _ignored, ...sansEcheance } = factureMixte;
    expect(paymentStatus(sansEcheance, '2026-06-01')).toBe('partial');
  });
});

describe('relances', () => {
  const impayee: Invoice = { ...factureMixte, payments: [] };

  it('ne relance pas avant le premier palier', () => {
    expect(reminderSchedule(impayee, '2026-02-03')).toBeNull();
  });

  it('propose la première relance à J+7', () => {
    expect(reminderSchedule(impayee, '2026-02-10')).toEqual({
      level: 1, daysAfterDue: 7, dueOn: '2026-02-07', daysOverdue: 10, balanceCents: 24_000, nextOn: '2026-02-15',
    });
  });

  it('propose la dernière relance après J+30, sauf si déjà envoyée', () => {
    const r = reminderSchedule(impayee, '2026-03-05');
    expect(r?.level).toBe(3);
    expect(r?.nextOn).toBeNull();
    expect(reminderSchedule(impayee, '2026-03-05', undefined, { sentCount: 3 })).toBeNull();
    expect(reminderSchedule(impayee, '2026-03-05', [30, 10], { sentCount: 1 })?.level).toBe(2);
  });

  it('ne relance ni facture payée, ni brouillon, ni devis, ni avoir, ni facture sans échéance', () => {
    expect(reminderSchedule(factureReparation, '2026-06-01')).toBeNull();
    expect(reminderSchedule({ ...impayee, status: 'draft' }, '2026-06-01')).toBeNull();
    expect(reminderSchedule({ ...impayee, kind: 'quote' }, '2026-06-01')).toBeNull();
    expect(reminderSchedule({ ...impayee, kind: 'credit_note' }, '2026-06-01')).toBeNull();
    const { dueAt: _ignored, ...sansEcheance } = impayee;
    expect(reminderSchedule(sansEcheance, '2026-06-01')).toBeNull();
  });
});
