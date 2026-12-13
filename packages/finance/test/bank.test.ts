import { describe, expect, it } from 'vitest';
import { bankLinkTarget, counterpartyOf, fingerprints, guessCategory, parseAmount, parseBankStatement, parseDay, proposeBankMatches, resolveBankLink, type BankLinkState, type MatchContext } from '../src/bank';

const CSV_SPLIT = `Compte professionnel n° 123;;;
Solde au 31/03/2027;1 234,56;;

Date opération;Date valeur;Libellé;Débit;Crédit
02/03/2027;02/03/2027;VIR SEPA RECU DE MME LUCIE MARTIN FACT F-2027-0012;;89,00
03/03/2027;03/03/2027;CB LA POSTE 02/03;-12,40;
05/03/2027;05/03/2027;"PRLV SEPA URSSAF ""COTISATIONS""";-245,00;
06/03/2027;06/03/2027;VIR SEPA RECU ETSY IRELAND PAYOUT;;312,50
06/03/2027;06/03/2027;CB CAFE DU PORT;-3,50;
06/03/2027;06/03/2027;CB CAFE DU PORT;-3,50;
`;

const CSV_AMOUNT = `Date,Description,Amount
2027-03-10,SUMUP PAYOUT 1234,"1,250.00"
2027-03-11,FRAIS TENUE DE COMPTE,-8.00
`;

const OFX = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20270312<TRNAMT>-64.90<NAME>PRLV SHOPIFY<MEMO>Abonnement
</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20270314120000<TRNAMT>150,00<NAME>VIR HELENE TISSOT
</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20270315<TRNAMT>0<NAME>RIEN
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe('lecture du relevé', () => {
  it('lit un CSV français débit / crédit avec lignes d’en-tête et guillemets', () => {
    const l = parseBankStatement(CSV_SPLIT);
    expect(l).toHaveLength(6);
    expect(l[0]).toEqual({ date: '2027-03-02', label: 'VIR SEPA RECU DE MME LUCIE MARTIN FACT F-2027-0012', amountCents: 8900 });
    expect(l[1]!.amountCents).toBe(-1240);
    expect(l[2]!.label).toBe('PRLV SEPA URSSAF "COTISATIONS"');
  });

  it('lit un CSV à colonne montant unique (séparateur virgule, format anglais)', () => {
    const l = parseBankStatement(CSV_AMOUNT);
    expect(l.map((x) => x.amountCents)).toEqual([125000, -800]);
    expect(l[0]!.date).toBe('2027-03-10');
  });

  it('lit un CSV tabulé sans colonne libellé', () => {
    const l = parseBankStatement('Date\tMontant\tTiers\n01/02/27\t-5,00\tBOULANGERIE\n');
    expect(l).toEqual([{ date: '2027-02-01', amountCents: -500, label: 'BOULANGERIE' }]);
  });

  it('lit un OFX et ignore les montants nuls', () => {
    const l = parseBankStatement(OFX);
    expect(l).toHaveLength(2);
    expect(l[0]).toEqual({ date: '2027-03-12', amountCents: -6490, label: 'PRLV SHOPIFY Abonnement' });
    expect(l[1]!.amountCents).toBe(15000);
  });

  it('renvoie vide quand aucun en-tête n’est reconnu', () => {
    expect(parseBankStatement('bonjour;monde\n1;2')).toEqual([]);
  });

  it('montants et dates', () => {
    expect(parseAmount('1 234,56 €')).toBe(123456);
    expect(parseAmount('1.234,56')).toBe(123456);
    expect(parseAmount('—')).toBeUndefined();
    expect(parseDay('31.12.2026')).toBe('2026-12-31');
    expect(parseDay('n/a')).toBeUndefined();
  });

  it('empreintes : deux opérations identiques restent distinctes, un réimport retombe sur les mêmes', () => {
    const l = parseBankStatement(CSV_SPLIT);
    const f = fingerprints(l);
    expect(new Set(f).size).toBe(f.length);
    expect(fingerprints(parseBankStatement(CSV_SPLIT))).toEqual(f);
  });
});

describe('reconnaissance', () => {
  it('devine la catégorie et le tiers', () => {
    expect(guessCategory('CB LA POSTE 02/03')).toBe('transport');
    expect(guessCategory('FRAIS TENUE DE COMPTE')).toBe('banque');
    expect(guessCategory('PRLV SHOPIFY Abonnement')).toBe('logiciel');
    expect(guessCategory('CB SUPERMARCHE')).toBeUndefined();
    expect(counterpartyOf('CB LA POSTE 02/03')).toBe('La Poste');
    expect(counterpartyOf('PRLV SEPA SHOPIFY INTERNATIONAL REF:ABC123')).toBe('Shopify International');
    expect(counterpartyOf('123')).toBe('123');
  });
});

describe('rapprochement', () => {
  const ctx: MatchContext = {
    invoices: [
      { id: 'i1', number: 'F-2027-0012', clientName: 'Lucie Martin', remainingCents: 8900, issuedAt: '2027-02-20' },
      { id: 'i2', number: 'F-2027-0013', clientName: 'Hélène Tissot', remainingCents: 15000, issuedAt: '2027-03-01' },
      { id: 'i3', number: 'F-2027-0014', clientName: 'Sarah Klein', remainingCents: 15000, issuedAt: '2027-03-02' },
    ],
    expenses: [{ id: 'e1', date: '2027-03-01', amountCents: 1240, supplier: 'La Poste' }],
    purchases: [{ id: 'p1', date: '2027-03-20', amountCents: 41000, supplier: 'Affineur', number: 'A-12' }],
  };
  const lines = [
    { id: 'a', date: '2027-03-02', label: 'VIR SEPA RECU DE MME LUCIE MARTIN', amountCents: 8900 },
    { id: 'b', date: '2027-03-14', label: 'VIR HELENE TISSOT', amountCents: 15000 },
    { id: 'c', date: '2027-03-15', label: 'VIR SEPA RECU', amountCents: 15000 },
    { id: 'd', date: '2027-03-06', label: 'VIR ETSY PAYOUT', amountCents: 31250 },
    { id: 'e', date: '2027-03-10', label: 'SUMUP PAYOUT', amountCents: 125000 },
    { id: 'f', date: '2027-03-03', label: 'CB LA POSTE', amountCents: -1240 },
    { id: 'g', date: '2027-03-05', label: 'PRLV URSSAF', amountCents: -24500 },
    { id: 'h', date: '2027-03-22', label: 'VIR AFFINAGE SUD', amountCents: -41000 },
    { id: 'i', date: '2027-03-23', label: 'RETRAIT DAB MARSEILLE', amountCents: -6000 },
    { id: 'j', date: '2027-03-24', label: 'CB COLISSIMO', amountCents: -890 },
    { id: 'k', date: '2027-03-25', label: 'CB BOULANGERIE', amountCents: -450 },
    { id: 'l', date: '2027-03-26', label: 'VIR INCONNU', amountCents: 777 },
  ];
  const p = proposeBankMatches(lines, ctx);

  it('rapproche les encaissements de factures (nom ou numéro dans le libellé = sûr)', () => {
    expect(p.get('a')).toEqual({ kind: 'invoice', invoiceId: 'i1', sure: true });
    expect(p.get('b')).toEqual({ kind: 'invoice', invoiceId: 'i2', sure: true });
    // Même montant, sans nom : la seule facture restante, virement → sûr
    expect(p.get('c')).toEqual({ kind: 'invoice', invoiceId: 'i3', sure: true });
  });

  it('reconnaît versements de plateformes et de terminaux', () => {
    expect(p.get('d')).toEqual({ kind: 'payout', source: 'eshop', sure: true });
    expect(p.get('e')).toEqual({ kind: 'payout', source: 'card', sure: true });
  });

  it('rapproche les débits connus, propose une dépense sinon', () => {
    expect(p.get('f')).toEqual({ kind: 'expense', expenseId: 'e1', sure: true });
    expect(p.get('g')).toEqual({ kind: 'urssaf', sure: true });
    expect(p.get('h')).toEqual({ kind: 'purchase', purchaseId: 'p1', sure: true });
    expect(p.get('i')).toEqual({ kind: 'internal', sure: false });
    expect(p.get('j')).toEqual({ kind: 'new_expense', category: 'transport', supplier: 'Colissimo', sure: false });
    expect(p.has('k')).toBe(false);
    expect(p.has('l')).toBe(false);
  });

  it('plusieurs factures du même montant sans indice : la plus ancienne, à vérifier', () => {
    const q = proposeBankMatches([{ id: 'x', date: '2027-03-20', label: 'VIR SEPA', amountCents: 15000 }], ctx);
    expect(q.get('x')).toEqual({ kind: 'invoice', invoiceId: 'i2', sure: false });
  });
});

describe('stand partagé', () => {
  const ctx: MatchContext = {
    invoices: [],
    expenses: [{ id: 'e9', date: '2027-04-02', amountCents: 98785, supplier: 'X' }],
    purchases: [],
    stand: [
      { ref: 'f1:lea', partnerName: 'Atelier Léa Morel', amountCents: 98785, date: '2027-03-30' },
      { ref: 'f1:nina', partnerName: 'Nina Bijoux', amountCents: -4200, date: '2027-03-30' },
      { ref: 'f1:zoe', partnerName: 'Zoé', amountCents: 5000, date: '2027-03-30' },
      { ref: 'f1:ana', partnerName: 'Ana', amountCents: 5000, date: '2027-03-30' },
    ],
  };
  it('reversement (débit) et remboursement (crédit) du montant du relevé', () => {
    const p = proposeBankMatches([
      { id: 'a', date: '2027-04-01', label: 'VIR SEPA EMIS LEA MOREL', amountCents: -98785 },
      { id: 'b', date: '2027-04-01', label: 'VIR RECU', amountCents: 4200 },
      { id: 'c', date: '2027-04-02', label: 'VIR SEPA EMIS', amountCents: -5000 },
      { id: 'd', date: '2027-03-01', label: 'VIR NINA', amountCents: 4200 },
    ], ctx);
    expect(p.get('a')).toEqual({ kind: 'stand', ref: 'f1:lea', direction: 'payout', sure: true });
    expect(p.get('b')).toEqual({ kind: 'stand', ref: 'f1:nina', direction: 'refund', sure: false });
    // Deux relevés du même montant sans nom dans le libellé : pas de proposition
    expect(p.get('c')?.kind).not.toBe('stand');
    // Avant le salon : pas un remboursement du stand
    expect(p.has('d')).toBe(false);
  });
});

describe('rapprochement vers un document supprimé', () => {
  const deleted = new Set(['expense:e1']);
  const isDeleted = (kind: string, id: string) => deleted.has(`${kind}:${id}`);
  it('se lit « à traiter » si la dépense liée est supprimée, sans toucher la ligne', () => {
    const line: BankLinkState & { id: string } = { id: 'l1', status: 'matched', matchKind: 'expense', expenseId: 'e1' };
    const r = resolveBankLink(line, isDeleted);
    expect(r).toMatchObject({ id: 'l1', status: 'new', matchKind: undefined, expenseId: undefined });
    expect(line.status).toBe('matched');
    expect(bankLinkTarget(line)).toEqual({ kind: 'expense', id: 'e1' });
  });
  it('reste rapprochée si la cible existe (ou après « Annuler » de la suppression)', () => {
    const line: BankLinkState = { status: 'matched', matchKind: 'expense', expenseId: 'e2' };
    expect(resolveBankLink(line, isDeleted)).toBe(line);
    deleted.add('expense:e2');
    expect(resolveBankLink(line, isDeleted).status).toBe('new');
    deleted.delete('expense:e2');
    expect(resolveBankLink(line, isDeleted).status).toBe('matched');
  });
  it('seule la cible du type de rapprochement compte ; opérations ignorées ou versements intacts', () => {
    expect(resolveBankLink({ status: 'matched', matchKind: 'invoice', invoiceId: 'f1', expenseId: 'e1' }, isDeleted).status).toBe('matched');
    expect(resolveBankLink({ status: 'matched', matchKind: 'eshop_payout' }, isDeleted).status).toBe('matched');
    expect(resolveBankLink({ status: 'ignored', matchKind: 'personal', expenseId: 'e1' }, isDeleted).status).toBe('ignored');
    expect(resolveBankLink({ status: 'matched', matchKind: 'purchase', purchaseId: 'p1' }, (k) => k === 'purchase')).toMatchObject({ status: 'new', purchaseId: undefined });
    expect(bankLinkTarget({ status: 'matched', matchKind: 'invoice', invoiceId: 'f1' })).toEqual({ kind: 'invoice', id: 'f1' });
    expect(bankLinkTarget({ status: 'new' })).toBeUndefined();
  });
});
