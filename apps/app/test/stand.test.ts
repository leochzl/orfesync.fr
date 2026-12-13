import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { OUTSIDE, WORKSHOP } from '@orfesync/stock';
import { useData } from '@/lib/data';
import { ensureBaseLocations, writeMovements } from '@/lib/domain/journal';
import { createFair, fairReport, packPieces, updateFair } from '@/lib/domain/fairs';
import { cancelPosSale, daySummary, localDay, paidCents, receiptText, recordPosSale } from '@/lib/domain/pos';
import { registryEntries } from '@/lib/domain/registry';
import { recettes } from '@/lib/domain/accounting';
import { saveWorkshop } from '@/lib/domain/workshop';
import { applyProposal, importStatement, proposals, undoLine } from '@/lib/domain/bank';
import {
  addKnownPartners, addPartnerItems, collectedForPartners, currentStatement, freezeStatement, knownPartners, parsePartnerItems, partnerStock,
  removePartner, removePartnerItem, savePartner, setCashHanded, setFeeSplit, settleStatement, standReport, statementState, unsettledPartners,
  workshopFeesCents, ensurePartnerRefs, partnerRefPrefix, draftCommissionInvoice, commissionInvoice,
} from '@/lib/domain/stand';
import { issueDocument, totalsOf } from '@/lib/domain/invoices';

let store: LocalStore;
let n = 0;

beforeEach(async () => {
  store = await LocalStore.open(`test-stand-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'A', label: 'Test' } as never);
  await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', preciousMetals: true });
});

async function newPiece(ref: string, extra: Record<string, unknown> = {}) {
  const p = await store.insert('pieces', { ref, label: 'Bague Lien', pricePublicCents: 12_000, priceProCents: 6_000, hallmarked: true, photoBlobIds: [], metal: 'au', fineness: 750, realWeightMg: 3_000, ...extra } as never);
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    writeMovements(b, [{ nature: 'production', pieceId: p.id, qty: 1, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, at: '2026-12-01T10:00:00Z' }]);
  });
  return p;
}

async function sharedFair() {
  const ring = await newPiece('LIC-26A-0001');
  const fairId = await createFair(store, { name: 'Marché de Noël', startDate: '2026-12-10', endDate: '2026-12-14' });
  await packPieces(store, fairId, [ring.id]);
  await updateFair(store, fairId, { fees: [{ label: 'Emplacement', amountCents: 18_000 }, { label: 'Repas', amountCents: 2_400, mine: true }] });
  const lea = await savePartner(store, fairId, { name: 'Atelier Léa Morel', email: 'lea@exemple.fr', siret: '123 456 789 00012', cardFeeBp: 175 });
  const nina = await savePartner(store, fairId, { name: 'Nina Bijoux' });
  const { items } = parsePartnerItems('Libellé ; Prix\nBoucles Écume ; 45 ; 2 ; LM-1\nCollier Sel\t120,00\n\nligne sans prix');
  await addPartnerItems(store, fairId, lea, items);
  return { ring, fairId, lea, nina, fair: () => store.get('fairs', fairId)! };
}

describe('stand partagé', () => {
  it('liste collée : en-tête ignoré, quantités, références, lignes illisibles signalées', () => {
    const r = parsePartnerItems('Désignation;Prix\nA ; 10 ; 3 ; R1\nB | 2,50\nC ; abc');
    expect(r.items).toEqual([{ label: 'A', priceCents: 1_000, qty: 3, ref: 'R1' }, { label: 'B', priceCents: 250, qty: 1 }]);
    expect(r.skipped).toEqual(['C ; abc']);
  });

  it('ticket mixte : remise répartie, seules les pièces de l’atelier en stock, livre de police et recettes', async () => {
    const { ring, fairId, lea, nina, fair } = await sharedFair();
    const ecume = fair().partners!.find((p) => p.id === lea)!.items[0]!;
    const sale = await recordPosSale(store, {
      fairId,
      lines: [{ pieceId: ring.id, priceCents: 12_000 }],
      partnerLines: [{ partnerId: lea, itemId: ecume.id, label: ecume.label, priceCents: 4_500 }, { partnerId: nina, label: 'Bague argent', priceCents: 3_500 }],
      discountCents: 2_000,
      method: 'card',
    });
    // 20 000 − 2 000 = 18 000 réparti au prorata : 10 800 / 4 050 / 3 150
    expect(sale.totalCents).toBe(10_800);
    expect(sale.discountCents).toBe(1_200);
    expect(sale.partnerLines!.map((l) => l.netCents)).toEqual([4_050, 3_150]);
    expect(sale.partnerTotalCents).toBe(7_200);
    expect(paidCents(sale)).toBe(18_000);
    expect(sale.movementIds).toHaveLength(1);
    expect(registryEntries(store).filter((e) => e.direction === 'out')).toHaveLength(1);

    // Recettes : seule la part de l'atelier.
    expect(recettes(store, 2026, { vatRegime: 'franchise' } as never).totalCents).toBe(10_800);
    // Bilan du salon : CA de l'atelier, sa part des frais (180 € / 3 + repas 24 €).
    expect(fairReport(store, fair())).toMatchObject({ revenueCents: 10_800, count: 1, feesCents: 6_000 + 2_400 });
    expect(workshopFeesCents(store, fair())).toBe(8_400);

    // Ticket : groupé par créatrice, mention d'encaissement pour compte de tiers, SIRET.
    const { text } = receiptText(store, sale);
    expect(text).toContain('Atelier Léa Morel (SIRET 12345678900012) — encaissé par Atelier des Lices pour le compte de Atelier Léa Morel');
    expect(text).toContain('Remise … −20,00');
    expect(text).toContain('Total … 180,00');

    // Clôture de journée : tout ce qui est encaissé, avec la part de chacune.
    const day = daySummary(store.all('posSales'), localDay(sale.at), fairId);
    expect(day.totalCents).toBe(18_000);
    expect(day.mineCents).toBe(10_800);
    expect(day.partners.get(lea)).toEqual({ totalCents: 4_050, byMethod: { card: 4_050 } });
    expect(day.pieces).toBe(3);
    expect(day.discountCents).toBe(2_000);

    // Stock des partenaires : une « Écume » vendue sur deux.
    expect(partnerStock(store, fair(), lea).map((x) => x.left)).toEqual([1, 1]);
    expect(collectedForPartners(store, Number(sale.at.slice(0, 4)))).toEqual([
      expect.objectContaining({ partnerName: 'Atelier Léa Morel', cents: 4_050, count: 1 }),
      expect.objectContaining({ partnerName: 'Nina Bijoux', cents: 3_150, count: 1 }),
    ]);
  });

  it('refus : partenaire inconnue, plus de stock, hors salon, panier vide', async () => {
    const { fairId, lea, fair } = await sharedFair();
    const sel = fair().partners!.find((p) => p.id === lea)!.items[1]!;
    await expect(recordPosSale(store, { fairId, lines: [], partnerLines: [{ partnerId: 'zoe', label: 'X', priceCents: 100 }], discountCents: 0, method: 'cash' })).rejects.toThrow(/inconnue/);
    await expect(recordPosSale(store, { lines: [], partnerLines: [{ partnerId: lea, label: 'X', priceCents: 100 }], discountCents: 0, method: 'cash' })).rejects.toThrow(/salon/);
    await expect(recordPosSale(store, { fairId, lines: [], discountCents: 0, method: 'cash' })).rejects.toThrow(/vide/);
    await recordPosSale(store, { fairId, lines: [], partnerLines: [{ partnerId: lea, itemId: sel.id, label: sel.label, priceCents: sel.priceCents }], discountCents: 0, method: 'cash' });
    await expect(recordPosSale(store, { fairId, lines: [], partnerLines: [{ partnerId: lea, itemId: sel.id, label: sel.label, priceCents: sel.priceCents }], discountCents: 0, method: 'cash' })).rejects.toThrow(/plus aucune/);
    // Ticket sans pièce de l'atelier : rien en recettes.
    expect(recettes(store, 2026, { vatRegime: 'franchise' } as never).rows).toHaveLength(0);
    await expect(removePartnerItem(store, fairId, lea, sel.id)).rejects.toThrow(/ticket/);
    await expect(removePartner(store, fairId, lea)).rejects.toThrow(/annulez/);
  });

  it('relevé : frais de carte, avance, espèces remises ; figé, rectificatif après annulation ; réglé', async () => {
    const { fairId, lea, nina, fair } = await sharedFair();
    await updateFair(store, fairId, { fees: [...fair().fees, { label: 'Nappe', amountCents: 3_000, paidBy: lea }] });
    const cash = await recordPosSale(store, { fairId, lines: [], partnerLines: [{ partnerId: lea, label: 'Bague', priceCents: 6_000 }], discountCents: 0, method: 'cash' });
    await recordPosSale(store, { fairId, lines: [], partnerLines: [{ partnerId: lea, label: 'Collier', priceCents: 20_000 }], discountCents: 0, method: 'card' });
    await setCashHanded(store, fairId, lea, 6_000);
    const s = currentStatement(store, fair(), lea);
    // Frais partagés 210 € / 3 = 70 € ; frais de carte 1,75 % de 200 € = 3,50 €
    expect(s).toMatchObject({ salesCents: 26_000, cardFeeCents: 350, feeShareCents: 7_000, advancedCents: 3_000, cashHandedCents: 6_000, netCents: 26_000 - 350 - 7_000 + 3_000 - 6_000 });
    expect(unsettledPartners(store, fair()).map((p) => p.id)).toEqual([lea, nina]);

    const v1 = await freezeStatement(store, fairId, lea);
    expect(v1.version).toBe(1);
    expect((await freezeStatement(store, fairId, lea)).version).toBe(1); // inchangé : même version
    await cancelPosSale(store, cash.id);
    const st = statementState(store, fair(), lea);
    expect(st.changed).toBe(true);
    expect(st.last!.statement.salesCents).toBe(26_000); // la version envoyée reste telle quelle
    const v2 = await freezeStatement(store, fairId, lea);
    expect(v2).toMatchObject({ version: 2, statement: { salesCents: 20_000 } });

    await settleStatement(store, fairId, lea, { date: '2026-12-16', method: 'transfer' });
    expect(statementState(store, fair(), lea).settled).toBe(true);
    // Nina : aucune vente, elle doit sa part des frais.
    expect(currentStatement(store, fair(), nina).netCents).toBe(-7_000);
    expect(unsettledPartners(store, fair()).map((p) => p.id)).toEqual([nina]);
  });

  it('frais au prorata et parts fixées ; bilan du stand', async () => {
    const { ring, fairId, lea, nina, fair } = await sharedFair();
    await recordPosSale(store, { fairId, lines: [{ pieceId: ring.id, priceCents: 12_000 }], partnerLines: [{ partnerId: lea, label: 'X', priceCents: 6_000 }], discountCents: 0, method: 'cash' });
    await setFeeSplit(store, fairId, 'prorata');
    expect(standReport(store, fair()).fees.share).toEqual({ me: 12_000, [lea]: 6_000, [nina]: 0 });
    await savePartner(store, fairId, { id: lea, name: 'Atelier Léa Morel', shareBp: 2_500 });
    await setFeeSplit(store, fairId, 'fixed');
    expect(standReport(store, fair()).fees.share).toEqual({ me: 13_500, [lea]: 4_500, [nina]: 0 });
    // Parts > 100 % : repli sur parts égales.
    await savePartner(store, fairId, { id: nina, name: 'Nina Bijoux', shareBp: 9_000 });
    expect(standReport(store, fair()).fees.share).toEqual({ me: 6_000, [lea]: 6_000, [nina]: 6_000 });
    const r = standReport(store, fair());
    expect(r.summary).toMatchObject({ totalCents: 18_000, count: 2 });
    expect(r.summary.byCreator[nina]).toEqual({ count: 0, revenueCents: 0, averageCents: 0 });
  });

  it('carnet : reprendre les partenaires d’un salon précédent (sans pièces ni espèces)', async () => {
    const { fairId, lea } = await sharedFair();
    await setCashHanded(store, fairId, lea, 1_000);
    const next = await createFair(store, { name: 'Salon de printemps', startDate: '2027-04-01', endDate: '2027-04-02' });
    expect(knownPartners(store, next).map((p) => p.name)).toEqual(['Atelier Léa Morel', 'Nina Bijoux']);
    await addKnownPartners(store, next, knownPartners(store, next));
    await addKnownPartners(store, next, knownPartners(store, next)); // pas de doublon
    const copy = store.get('fairs', next)!.partners!;
    expect(copy).toHaveLength(2);
    expect(copy.find((p) => p.id === lea)).toMatchObject({ items: [], cardFeeBp: 175 });
    expect(copy.find((p) => p.id === lea)!.cashHandedCents).toBeUndefined();
  });

  it('relevé bancaire : reversement proposé, relevé réglé, défaire', async () => {
    const { fairId, lea, fair } = await sharedFair();
    await recordPosSale(store, { fairId, lines: [], partnerLines: [{ partnerId: lea, label: 'Collier', priceCents: 20_000 }], discountCents: 0, method: 'card' });
    const net = currentStatement(store, fair(), lea).netCents; // 200 − 3,50 − 60
    expect(net).toBe(13_650);
    await importStatement(store, [{ date: '2026-12-20', label: 'VIR SEPA EMIS LEA MOREL', amountCents: -net }]);
    const line = store.all('bankLines')[0]!;
    const p = proposals(store, [line]).get(line.id)!;
    expect(p).toEqual({ kind: 'stand', ref: `${fairId}:${lea}`, direction: 'payout', sure: true });
    await applyProposal(store, line, p);
    expect(store.get('bankLines', line.id)).toMatchObject({ status: 'matched', matchKind: 'stand_payout', standRef: `${fairId}:${lea}` });
    expect(statementState(store, fair(), lea)).toMatchObject({ settled: true, last: { settledAt: '2026-12-20', settledMethod: 'transfer' } });
    await undoLine(store, store.get('bankLines', line.id)!);
    expect(statementState(store, fair(), lea).settled).toBe(false);
    expect(store.get('bankLines', line.id)!.standRef).toBeUndefined();
  });

  it('liste en CSV à virgules (guillemets)', () => {
    const r = parsePartnerItems('libelle,prix,quantite,ref\n"Bague, argent","12,50",2,R9\nPendentif,30');
    expect(r.items).toEqual([{ label: 'Bague, argent', priceCents: 1_250, qty: 2, ref: 'R9' }, { label: 'Pendentif', priceCents: 3_000, qty: 1 }]);
  });

  it('étiquettes provisoires : références attribuées sans doublon, lues par la caisse', async () => {
    const { fairId, lea, fair } = await sharedFair();
    expect(partnerRefPrefix('Atelier Léa Morel')).toBe('ALM');
    expect(partnerRefPrefix('Nina')).toBe('NIN');
    await addPartnerItems(store, fairId, lea, [{ label: 'Bague X', priceCents: 1_000, qty: 1, ref: 'ALM-01' }]);
    expect(await ensurePartnerRefs(store, fairId, lea)).toBe(1);
    const refs = fair().partners!.find((p) => p.id === lea)!.items.map((i) => i.ref);
    expect(refs).toEqual(['LM-1', 'ALM-02', 'ALM-01']);
    expect(await ensurePartnerRefs(store, fairId, lea)).toBe(0);
    const collier = fair().partners!.find((p) => p.id === lea)!.items[1]!;
    const sale = await recordPosSale(store, { fairId, method: 'card', discountCents: 0, lines: [], partnerLines: [{ partnerId: lea, itemId: collier.id, label: collier.label, priceCents: collier.priceCents }] });
    expect(sale.partnerTotalCents).toBe(12_000);
  });

  it('facture de la commission : brouillon prestation, client créé une fois, TTC si assujetti', async () => {
    const { fairId, lea, fair } = await sharedFair();
    await expect(draftCommissionInvoice(store, fairId, lea, { vatRegime: 'franchise' })).rejects.toThrow(/Aucune commission/);
    await savePartner(store, fairId, { id: lea, name: 'Atelier Léa Morel', email: 'lea@exemple.fr', commissionBp: 1_000 });
    const ecume = fair().partners!.find((p) => p.id === lea)!.items[0]!;
    await recordPosSale(store, { fairId, method: 'cash', discountCents: 0, lines: [], partnerLines: [{ partnerId: lea, itemId: ecume.id, label: ecume.label, priceCents: 4_500 }] });
    const draft = await draftCommissionInvoice(store, fairId, lea, { vatRegime: 'franchise' });
    expect(draft.status).toBe('draft');
    expect(draft.lines).toEqual([expect.objectContaining({ nature: 'service', qty: 1, unitPriceCents: 450 })]);
    const p = fair().partners!.find((x) => x.id === lea)!;
    expect(p.commissionInvoiceId).toBe(draft.id);
    expect(store.get('clients', p.clientId!)).toMatchObject({ kind: 'b2b', name: 'Atelier Léa Morel', email: 'lea@exemple.fr' });
    // Assujetti : 4,50 € TTC → 3,75 € HT ; même brouillon, même client.
    const again = await draftCommissionInvoice(store, fairId, lea, { vatRegime: 'assujetti' });
    expect(again.id).toBe(draft.id);
    expect(again.lines[0]!.unitPriceCents).toBe(375);
    expect(totalsOf(again, { vatRegime: 'assujetti' }).ttcCents).toBe(450);
    expect(store.all('clients').filter((c) => !c.deletedAt)).toHaveLength(1);
    await issueDocument(store, draft.id);
    const issued = await draftCommissionInvoice(store, fairId, lea, { vatRegime: 'franchise' });
    expect(issued.status).not.toBe('draft');
    expect(commissionInvoice(store, fair().partners!.find((x) => x.id === lea)!)?.id).toBe(draft.id);
  });
});
