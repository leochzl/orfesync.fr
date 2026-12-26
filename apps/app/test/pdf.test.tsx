/**
 * Rendu des PDF à la marque de l'atelier (docs/9_PROPAGATION.md §3) en Node, avec les vraies polices Geist.
 * Données fictives. `PDF_OUT=/chemin` écrit les fichiers pour les regarder.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { appendEntry, type RegistryEntry } from '@orfesync/registry';
import type { Certificate, ConsignmentRecord, Fair, PosSale, Purchase, Workshop } from '@orfesync/db-local';
import { brandOf, clean, forPro, initialsOf, isHexColor, registerPdfFonts, tint } from '@/features/pdf/kit';
import { InvoiceDocument } from '@/features/invoices/invoice-pdf';
import { DepositDocument, StatementDocument } from '@/features/consignment/pdf';
import { CertificateDocument } from '@/features/certificates/certificate-pdf';
import { PoliceDocument } from '@/features/registry/police-pdf';
import { ReceiptDocument } from '@/features/purchases/receipt-pdf';
import { FairDocument } from '@/features/fairs/fair-pdf';
import type { DocPrintData } from '@/lib/domain/invoices';
import type { DepositRow } from '@/lib/domain/consignments';
import { verifyChain } from '@orfesync/registry';

registerPdfFonts(path.resolve(import.meta.dirname, '../public/fonts/pdf'));

const base = { createdAt: '', updatedAt: '', hlc: '', deviceId: 'd' };
const workshop: Partial<Workshop> = {
  nomCommercial: 'Atelier Lune Fauve',
  raisonSociale: 'Camille Ferrand',
  siret: '12345678900011',
  address: { line1: '4 rue des Orfèvres', postalCode: '69002', city: 'Lyon' },
  email: 'bonjour@lunefauve.example',
  phone: '06 00 00 00 00',
  vatRegime: 'franchise',
  hallmark: { letters: 'CF', symbol: 'croissant' },
  assayOffice: 'Lyon',
  declarationExistence: { number: 'DE-2026-0042', date: '2026-01-15' },
  branding: { accent: '#2f5d62' },
};
const brand = brandOf(workshop);
const out = process.env.PDF_OUT;
if (out) mkdirSync(out, { recursive: true });

async function render(name: string, doc: React.ReactElement) {
  const buf = await renderToBuffer(doc as Parameters<typeof renderToBuffer>[0]);
  if (out) writeFileSync(path.join(out, `${name}.pdf`), buf);
  expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(buf.length).toBeGreaterThan(2000);
  return buf;
}

describe('gabarit PDF', () => {
  it('marque : accent, monogramme, mention OrfèSync, nettoyage', () => {
    expect(brand.accent).toBe('#2f5d62');
    expect(brand.initials).toBe('AL');
    expect(initialsOf('Atelier de la Mer')).toBe('AM');
    expect(brand.poweredBy).toBe(true);
    // Ancien réglage « masquer la mention » : ignoré, la mention reste affichée
    expect(brandOf({ ...workshop, branding: { poweredBy: false, accent: 'rouge' } })).toMatchObject({ poweredBy: true, accent: '#8a2a35' });
    expect(isHexColor('#AbC123')).toBe(true);
    expect(tint('#000000', 0.5)).toBe('#808080');
    expect(clean('1 234,00 €')).toBe('1 234,00 €');
  });
});

describe('rendu des PDF', () => {
  it('facture, devis brouillon', async () => {
    const d: DocPrintData = {
      kind: 'invoice', title: 'Facture', number: 'F-A-2026-0007', draft: false, issuedAt: '2026-12-02', dueAt: '2027-01-01', dueLabel: 'Échéance',
      seller: { name: 'Atelier Lune Fauve', address: '4 rue des Orfèvres, 69002 Lyon', siret: '12345678900011', email: 'bonjour@lunefauve.example', iban: 'FR76 0000 0000 0000 0000 0000 000' },
      hallmark: 'Poinçon de maître : croissant CF',
      client: { name: 'Boutique Les Galets', address: '12 quai du Port, 13002 Marseille' },
      lines: [
        { label: 'Bague Lune, argent 925', detail: 'Réf. LUN-26-0012 · 925 ‰ · 4,20 g', nature: 'Vente', qty: 1, unitCents: 12_000, totalCents: 12_000 },
        { label: 'Mise à taille', nature: 'Prestation', qty: 1, unitCents: 2_500, totalCents: 2_500 },
      ],
      vatRegime: 'franchise',
      totals: { htCents: 14_500, vatCents: 0, ttcCents: 14_500, bySale: { htCents: 12_000, vatCents: 0, ttcCents: 12_000 }, byService: { htCents: 2_500, vatCents: 0, ttcCents: 2_500 }, vatByRate: [] },
      deductions: [{ label: 'Acompte F-A-2026-0005', cents: 5_000 }], paidCents: 0, balanceCents: 9_500,
      mentions: ['TVA non applicable, art. 293 B du CGI (mention à faire valider).', 'Pénalités de retard : taux à faire valider.'],
      branding: { accent: '#2f5d62' },
    };
    await render('facture', <InvoiceDocument d={d} />);
    await render('facture-pro', <InvoiceDocument d={{ ...d, pro: true }} brand={await forPro(brand, 'test')} />);
    await render('devis-brouillon', <InvoiceDocument d={{ ...d, kind: 'quote', title: 'Devis', draft: true, dueLabel: 'Valable jusqu’au', branding: { poweredBy: false } }} />);
  });

  it('bon de dépôt avec portail, relevé', async () => {
    const c: ConsignmentRecord = {
      ...base, id: 'c1', number: 'D-A-2026-0003', shopId: 's', locationId: 'l', startDate: '2026-11-02', dueDate: '2027-02-02',
      terms: { mode: 'commission', ratePct: 35 }, status: 'active', declarations: [], returnedIds: [], missingIds: [],
      pieces: [], portalUrl: 'https://app.orfesync.fr/depot/exemple', conditions: 'Relevé mensuel des ventes, paiement à 30 jours.',
    };
    const rows: DepositRow[] = Array.from({ length: 14 }, (_, i) => ({
      pieceId: `p${i}`, ref: `LUN-26-${String(i + 1).padStart(4, '0')}`, pricePublicCents: 8_000 + i * 500, priceProCents: 4_000, addedAt: '2026-11-02T10:00:00Z', addendum: i < 10 ? 0 : 1,
      netCents: Math.round((8_000 + i * 500) * 0.65), state: i % 4 === 0 ? 'sold' : 'deposit',
      piece: { ...base, id: `p${i}`, ref: `LUN-26-${i}`, label: `Boucles Marée n° ${i + 1}`, metal: 'ag', fineness: 925, realWeightMg: 3_120 + i * 10, pricePublicCents: 0, priceProCents: 0, hallmarked: true, photoBlobIds: [] },
    }));
    const shop = { ...base, id: 's', kind: 'b2b' as const, name: 'Boutique Les Galets', address: { line1: '12 quai du Port', postalCode: '13002', city: 'Marseille' } };
    const pro = await forPro(brand, 'test');
    expect(pro.audience).toBe('pro');
    expect(pro.proQr).toMatch(/^data:image\/png/);
    await render('bon-de-depot', <DepositDocument c={c} shop={shop as never} rows={rows} photos={{}} brand={pro} qr={undefined} />);
    const QR = await import('qrcode');
    const qr = await QR.toDataURL(c.portalUrl!, { margin: 0, width: 200 });
    await render('avenant', <DepositDocument c={c} shop={shop as never} rows={rows} photos={{}} addendum={1} brand={brand} qr={qr} />);
    await render('releve', <StatementDocument c={c} shop={shop as never} rows={rows} photos={{}} brand={pro} qr={qr} />);
  });

  it('certificat A6', async () => {
    const cert: Certificate = { ...base, id: 'k', number: 'C-A-2026-0001', pieceId: 'p', issuedAt: '2026-12-01', content: { label: 'Bague Lune', ref: 'LUN-26-0012', metal: 'au', fineness: 750, weightMg: 4_200, hallmarks: 'Tête d’aigle, CF', recycled: true, maker: 'Atelier Lune Fauve' } };
    const QR = await import('qrcode');
    await render('certificat', <CertificateDocument c={cert} brand={brand} qr={await QR.toDataURL('https://orfesync.fr/a/exemple', { margin: 0 })} />);
  });

  it('livre de police', async () => {
    let entries: RegistryEntry[] = [];
    for (let i = 0; i < 40; i++) {
      entries = [...entries, appendEntry(entries, {
        at: `2026-${String(1 + (i % 11)).padStart(2, '0')}-1${i % 9}T10:00:00.000Z`, direction: i % 3 ? 'in' : 'out', nature: i % 3 ? 'purchase_individual' : 'sale',
        movementId: `m${i}`, designation: `Lot de bijoux anciens n° ${i + 1}`, metal: i % 2 ? 'au' : 'ag', fineness: i % 2 ? 750 : 925, weightMg: 5_000 + i * 113,
        counterparty: { kind: 'individual', name: `Client·e fictif·ve ${i + 1}`, address: '1 rue Exemple, 69000 Lyon', idDocument: { type: 'cni', number: `X${1000 + i}` } },
        priceCents: 10_000 + i * 250, payment: 'transfer', docRef: `ACH-A-2026-${i + 1}`,
      }, { id: `e${i}`, series: 'A' })];
    }
    await render('livre-de-police', <PoliceDocument entries={entries} all={entries} workshop={workshop} brand={brand} check={verifyChain(entries)} scope="Toutes les écritures" paramsFrom="2026-01-01" />);
  });

  it('reçu de rachat', async () => {
    const p: Purchase = {
      ...base, id: 'a', kind: 'individual', number: 'ACH-A-2026-0009', at: '2026-12-03T15:20:00Z', counterpartyId: 'cp',
      lines: [{ designation: 'Chaîne cassée', materialId: 'm', metal: 'au', fineness: 750, weightMg: 6_350, qty: 6_350, priceCents: 21_000, hallmarks: 'Tête d’aigle' }],
      totalCents: 21_000, payment: { method: 'transfer', ref: 'VIR-1203' }, movementIds: [],
    };
    const cp = { ...base, id: 'cp', kind: 'individual' as const, name: 'Durand', firstName: 'Alex', address: { line1: '1 rue Exemple', postalCode: '69000', city: 'Lyon' }, idDocument: { type: 'cni' as const, number: 'X12345', issuedBy: 'Préfecture du Rhône' } };
    await render('recu-rachat', <ReceiptDocument purchase={p} counterparty={cp} workshop={workshop} materials={new Map()} entries={[{ series: 'A', seq: 12 }]} brand={brand} />);
  });

  it('bilan de salon', async () => {
    const fair: Fair = { ...base, id: 'f', number: 'SAL-A-2026-0002', name: 'Marché de créateurs de Noël', place: 'Lyon', startDate: '2026-12-05', endDate: '2026-12-07', fees: [{ label: 'Emplacement', amountCents: 12_000 }, { label: 'Transport', amountCents: 3_500 }], locationId: 'l', status: 'closed' };
    const tickets: PosSale[] = Array.from({ length: 6 }, (_, i) => ({ ...base, id: `t${i}`, fairId: 'f', number: `T-A-${i + 1}`, at: '2026-12-06T14:00:00Z', lines: [{ pieceId: `p${i}`, label: `Boucles Marée n° ${i + 1}`, priceCents: 6_500 }], discountCents: 0, totalCents: 6_500, method: i % 2 ? 'card' : 'cash', movementIds: [] }));
    const report = { revenueCents: 39_000, count: 6, averageCents: 6_500, feesCents: 15_500, marginCents: 11_000, byMethod: { cash: { count: 3, revenueCents: 19_500 }, card: { count: 3, revenueCents: 19_500 } }, byModel: { m1: { count: 4, revenueCents: 26_000 } }, missingCost: ['p5'] };
    await render('bilan-salon', <FairDocument fair={fair} report={report} modelNames={{ m1: 'Boucles Marée' }} tickets={tickets} brand={brand} />);
  });
});
