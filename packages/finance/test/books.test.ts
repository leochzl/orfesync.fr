import { describe, expect, it } from 'vitest';
import {
  PURCHASES_CSV_COLUMNS, RECETTES_CSV_COLUMNS, inferColumns, purchaseRegister, recettesBook, toAccountingCsv,
} from '../src';
import type { Invoice, Purchase } from '../src';
import { atelierAssujetti, avoirMiseATaille, factureMixte, factureReparation, ticketSalon } from './fixtures';

const achats: Purchase[] = [
  { date: '2026-03-02', supplier: 'Métaux du Sud', label: 'Fil argent 925, 50 g', amountCents: 6_200, method: 'card', docRef: 'FA-778' },
  { date: '2026-01-10', supplier: 'Boîtes & Co', label: 'Écrins', amountCents: 4_500, method: 'transfer' },
  { date: '2026-01-10', supplier: 'Apprêts Martin', label: 'Fermoirs', amountCents: 1_990, method: 'card' },
  { date: '2025-12-30', supplier: 'Métaux du Sud', label: 'Plaque', amountCents: 9_900, method: 'card' },
];

describe('registre des achats', () => {
  it('filtre l\'année, trie par date puis fournisseur et totalise', () => {
    const r = purchaseRegister(achats, 2026);
    expect(r.rows.map((p) => p.label)).toEqual(['Fermoirs', 'Écrins', 'Fil argent 925, 50 g']);
    expect(r.totalCents).toBe(12_690);
  });
});

describe('livre des recettes', () => {
  it('liste les encaissements dans l\'ordre chronologique, avoirs en négatif', () => {
    const devis: Invoice = { ...factureMixte, id: 'q', kind: 'quote' };
    const book = recettesBook([factureMixte, factureReparation, avoirMiseATaille, devis], [ticketSalon], 2026);
    expect(book.rows.map((r) => [r.date, r.ref, r.nature, r.amountCents, r.method])).toEqual([
      ['2026-01-20', 'F-A-2026-0002', 'service', 8_000, 'card'],
      ['2026-02-10', 'F-A-2026-0001', 'mixed', 12_000, 'transfer'],
      ['2026-02-14', 'T-0001', 'sale', 9_000, 'card'],
      ['2026-03-05', 'AV-A-2026-0001', 'service', -3_500, 'transfer'],
    ]);
    expect(book.rows[1]).toMatchObject({ client: 'Mme Martin', saleCents: 9_000, serviceCents: 3_000, source: 'invoice' });
    expect(book.totalCents).toBe(25_500);
    expect(book.salesCents).toBe(18_000);
    expect(book.servicesCents).toBe(7_500);
  });

  it('ignore les autres années, les tickets facturés et utilise l\'id à défaut de numéro', () => {
    const { number: _n, clientName: _c, ...sansNumero } = factureReparation;
    const book = recettesBook(
      [sansNumero, factureMixte],
      [{ ...ticketSalon, invoiceId: 'inv-2' }, { ...ticketSalon, id: 'pos-x', ref: undefined, at: '2025-12-01' }],
      2026,
      atelierAssujetti,
    );
    expect(book.rows.map((r) => r.ref)).toEqual(['inv-2', 'F-A-2026-0001']);
    expect(book.rows[0]?.client).toBe('');
    expect(recettesBook([factureMixte], undefined, 2027).rows).toEqual([]);
  });

  it('accepte un ticket sans référence ni nature', () => {
    const book = recettesBook([], [{ id: 'pos-9', at: '2026-05-01', lines: [{ priceCents: 2_000 }], method: 'cash' }], 2026);
    expect(book.rows[0]).toMatchObject({ ref: 'pos-9', nature: 'sale', amountCents: 2_000, source: 'pos' });
  });
});

describe('export comptable CSV', () => {
  it('produit un CSV avec BOM, « ; », virgule décimale et CRLF', () => {
    const book = recettesBook([factureMixte], [], 2026);
    const csv = toAccountingCsv(book.rows as never, RECETTES_CSV_COLUMNS);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe(
      '﻿Date;Référence;Client;Nature;Ventes;Prestations;Montant;Mode de paiement\r\n' +
        '10/02/2026;F-A-2026-0001;Mme Martin;mixed;90,00;30,00;120,00;Virement\r\n',
    );
  });

  it('échappe les guillemets, points-virgules et retours à la ligne', () => {
    const csv = toAccountingCsv(
      [{ date: '2026-01-10', supplier: 'Boîtes "Écrin"; Cie', label: 'ligne 1\nligne 2', amountCents: -1_234, method: 'zz', docRef: null }],
      PURCHASES_CSV_COLUMNS,
    );
    expect(csv.split('\r\n')[1]).toBe('10/01/2026;"Boîtes ""Écrin""; Cie";"ligne 1\nligne 2";-12,34;zz;');
  });

  it('déduit les colonnes : les clés en « Cents » deviennent des montants', () => {
    const rows = [{ compte: '706000', libelle: 'Ventes', totalCents: 150_050, taux: 12.3, ok: true }];
    expect(inferColumns(rows)).toEqual([
      { key: 'compte', header: 'compte' },
      { key: 'libelle', header: 'libelle' },
      { key: 'totalCents', header: 'total', type: 'cents' },
      { key: 'taux', header: 'taux' },
      { key: 'ok', header: 'ok' },
    ]);
    expect(toAccountingCsv(rows)).toBe('﻿compte;libelle;total;taux;ok\r\n706000;Ventes;1500,50;12,3;true\r\n');
    expect(toAccountingCsv([])).toBe('﻿\r\n');
  });
});
