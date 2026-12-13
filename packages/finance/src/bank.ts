/**
 * Relevé bancaire (docs/12_RELEVE_BANCAIRE.md) : lecture du fichier exporté par la banque (CSV ou OFX), empreinte
 * anti-doublon, et propositions de rapprochement avec ce qu'OrfèSync connaît déjà (factures à encaisser, versements
 * des plateformes et des terminaux de paiement, dépenses et achats saisis), ou une catégorie de dépense devinée.
 * Rien n'est validé seul : la créatrice confirme chaque proposition (en masse pour les propositions sûres).
 * TypeScript pur, sans DOM : le fichier est lu sur l'appareil par l'app, puis passé ici en texte.
 */
import { diffDays } from './util';

export interface StatementLine {
  date: string; // AAAA-MM-JJ
  label: string;
  /** > 0 = crédit (argent reçu), < 0 = débit. */
  amountCents: number;
}

export const normLabel = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim();

export function parseAmount(s: string): number | undefined {
  let t = s.replace(/[\s  €]/g, '').replace(/[^\d,.\-+]/g, '');
  if (!/\d/.test(t)) return undefined;
  const lc = t.lastIndexOf(','), ld = t.lastIndexOf('.');
  if (lc > -1 && ld > -1) t = lc > ld ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (lc > -1) t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : undefined;
}

export function parseDay(s: string): string | undefined {
  const t = s.trim();
  let m = t.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (m) return `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return undefined;
}

/** OFX / QFX (SGML ou XML) : une opération par <STMTTRN>. */
function parseOfx(text: string): StatementLine[] {
  const out: StatementLine[] = [];
  for (const block of text.split(/<STMTTRN>/i).slice(1)) {
    const tag = (n: string) => block.match(new RegExp(`<${n}>([^<\\r\\n]*)`, 'i'))?.[1]?.trim();
    const date = parseDay(tag('DTPOSTED') ?? '');
    const amount = parseAmount(tag('TRNAMT') ?? '');
    if (date && amount !== undefined && amount !== 0) out.push({ date, amountCents: amount, label: [tag('NAME'), tag('MEMO')].filter(Boolean).join(' ') });
  }
  return out;
}

function splitCsvLine(l: string, sep: string): string[] {
  const cells: string[] = [];
  let cur = '', q = false;
  for (let i = 0; i < l.length; i++) {
    const ch = l[i]!;
    if (ch === '"') {
      if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (ch === sep && !q) { cells.push(cur); cur = ''; } else cur += ch;
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

/**
 * CSV des banques françaises : séparateur « ; », « , » ou tabulation, en-tête variable (parfois précédé de lignes
 * d'information). Colonnes reconnues : date (opération, sinon valeur), libellé, montant, ou débit + crédit.
 */
function parseCsv(text: string): StatementLine[] {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim());
  const head = lines.slice(0, 12).join('\n');
  const count = (c: string) => head.split(c).length - 1;
  const sep = count('\t') > count(';') && count('\t') > count(',') ? '\t' : count(';') >= count(',') / 2 ? ';' : ',';
  const rows = lines.map((l) => splitCsvLine(l, sep));
  const hi = rows.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /(montant|credit|crédit|debit|débit|amount)/i.test(c)));
  if (hi < 0) return [];
  const h = rows[hi]!.map(normLabel);
  const col = (...re: RegExp[]) => {
    for (const r of re) { const i = h.findIndex((c) => r.test(c)); if (i >= 0) return i; }
    return -1;
  };
  const iDate = col(/DATE (D.)?OP/, /^DATE$/, /DATE COMPTA/, /DATE/);
  const iLabel = col(/LIBELLE/, /DESCRIPTION/, /INTITULE/, /DETAIL/, /NATURE/, /CONTREPARTIE/, /COUNTERPARTY/);
  const iAmount = col(/^MONTANT/, /AMOUNT/);
  const iCredit = col(/CREDIT/);
  const iDebit = col(/DEBIT/);
  const out: StatementLine[] = [];
  for (const r of rows.slice(hi + 1)) {
    const date = parseDay(r[iDate] ?? '');
    if (!date) continue;
    let amount: number | undefined;
    if (iAmount >= 0 && r[iAmount]) amount = parseAmount(r[iAmount]!);
    else {
      const c = iCredit >= 0 ? parseAmount(r[iCredit] ?? '') : undefined;
      const d = iDebit >= 0 ? parseAmount(r[iDebit] ?? '') : undefined;
      amount = c ? Math.abs(c) : d ? -Math.abs(d) : undefined;
    }
    if (!amount) continue;
    const label = iLabel >= 0 ? r[iLabel] ?? '' : r.filter((_, i) => i !== iDate && i !== iAmount && i !== iCredit && i !== iDebit).join(' ');
    out.push({ date, amountCents: amount, label: label.replace(/\s+/g, ' ').trim() });
  }
  return out;
}

/** Relevé exporté par la banque → opérations. Le PDF n'est pas lu. */
export function parseBankStatement(text: string): StatementLine[] {
  return /<OFX>|<STMTTRN>/i.test(text) ? parseOfx(text) : parseCsv(text);
}

/**
 * Empreintes anti-doublon : date + montant + libellé normalisé + rang de l'opération identique dans le fichier
 * (deux cafés de 3,50 € le même jour restent deux opérations ; réimporter le même mois ne double rien).
 */
export function fingerprints(lines: StatementLine[]): string[] {
  const seen = new Map<string, number>();
  return lines.map((l) => {
    const base = `${l.date}|${l.amountCents}|${normLabel(l.label).replace(/[^A-Z0-9]/g, '').slice(0, 40)}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}|${n}`;
  });
}

// ------------------------------------------------------------------ reconnaissance des libellés
export type ExpenseCategory = 'matiere' | 'fournitures' | 'outillage' | 'salons' | 'garantie' | 'emballage' | 'transport' | 'logiciel' | 'banque' | 'autre';

/** Plateformes de vente en ligne : leurs versements regroupent des ventes déjà importées (tickets « en ligne »). */
const ESHOP_PAYOUT = [/\bSHOPIFY\b/, /\bETSY\b/, /\bSQUARESPACE\b/, /\bSTRIPE\b/, /\bPAYPAL\b/, /\bWOOCOMMERCE\b/, /\bWOOPAYMENTS\b/];
/** Terminaux et remises carte : ventes par carte déjà comptées (tickets de caisse, factures payées par carte). */
const CARD_PAYOUT = [/\bSUMUP\b/, /\bZETTLE\b/, /\bIZETTLE\b/, /\bREM(ISE)? ?CB\b/, /\bREMISE CARTE/, /\bTPE\b/];
const URSSAF = [/\bURSSAF\b/];
const INTERNAL = [/\bVIR(EMENT)? (INTERNE|PERMANENT) .*(PERSO|EPARGNE|LIVRET)/, /\bVERS(EMENT)? .*LIVRET/, /\bRETRAIT\b/, /\bRETRAIT DAB\b/];

const CATEGORY_WORDS: [ExpenseCategory, RegExp[]][] = [
  ['banque', [/\bFRAIS\b/, /\bCOTIS(ATION)?S? (CARTE|CB|COMPTE|OFFRE|FORFAIT)/, /\bCOMMISSIONS?\b/, /\bAGIOS?\b/, /\bABONNEMENT (BANQUE|COMPTE)/, /\bTENUE DE COMPTE/]],
  ['garantie', [/\bGARANTIE\b/, /\bDGDDI\b/, /\bDOUANES?\b/, /\bPOINCON/]],
  ['transport', [/\bLA POSTE\b/, /\bCOLISSIMO\b/, /\bCHRONOPOST\b/, /\bMONDIAL RELAY\b/, /\bSNCF\b/, /\bSENDCLOUD\b/, /\bBOXTAL\b/, /\bUPS\b/, /\bDHL\b/, /\bTOTAL ?ENERGIES\b/, /\bCARBURANT\b/, /\bPEAGE\b/, /\bPARKING\b/]],
  ['salons', [/\bSALON\b/, /\bMARCHE (DE|DES|ARTISAN)/, /\bEMPLACEMENT\b/, /\bEXPOSANT\b/, /\bFOIRE\b/]],
  ['emballage', [/\bEMBALLAGE/, /\bECRIN/, /\bPOCHETTE/, /\bCARTONNAGE/]],
  ['logiciel', [/\bORFESYNC\b/, /\bSHOPIFY\b/, /\bETSY\b/, /\bSQUARESPACE\b/, /\bWOOCOMMERCE\b/, /\bWORDPRESS\b/, /\bCANVA\b/, /\bADOBE\b/, /\bGOOGLE\b/, /\bAPPLE\.COM\b/, /\bMICROSOFT\b/, /\bOVH\b/, /\bIONOS\b/, /\bO2SWITCH\b/]],
  ['matiere', [/\bMETAUX\b/, /\bAFFINAGE\b/, /\bAFFINEUR\b/, /\bAPPRETS?\b/, /\bFIL ARGENT\b/, /\bOR FIN\b/]],
  ['outillage', [/\bOUTIL/, /\bBRICO/, /\bLEROY MERLIN\b/, /\bCASTORAMA\b/]],
];

const has = (label: string, list: RegExp[]) => list.some((r) => r.test(label));
export const guessCategory = (label: string): ExpenseCategory | undefined => CATEGORY_WORDS.find(([, re]) => has(normLabel(label), re))?.[0];

/** Nom lisible du tiers d'après le libellé bancaire (« CB LA POSTE 12/03 » → « La Poste »). */
export function counterpartyOf(label: string): string {
  const t = normLabel(label)
    .replace(/^(PRLV( SEPA)?|PRELEVEMENT( SEPA)?|CB|CARTE( X?\d+)?|PAIEMENT( PAR)? CARTE|VIR(EMENT)?( SEPA)?( RECU| EMIS)?( DE| A)?|ACHAT CB)\s+/, '')
    .replace(/\b(X{2,}\d+|\d{2}[/.]\d{2}([/.]\d{2,4})?|FACT(URE)? ?\d+|REF:? ?\S+|ECH(EANCE)?:? ?\S+)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = t.split(' ').filter((w) => w && !/^\d+$/.test(w)).slice(0, 3).join(' ');
  return words.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) || label.trim().slice(0, 40);
}

// ------------------------------------------------------------------ rapprochement
/** État de rapprochement d'une opération, tel qu'enregistré (sous-ensemble de la ligne de relevé). */
export interface BankLinkState {
  status: 'new' | 'matched' | 'ignored';
  matchKind?: string;
  invoiceId?: string;
  expenseId?: string;
  purchaseId?: string;
  paymentAt?: string;
}
export type BankLinkedDoc = 'invoice' | 'expense' | 'purchase';

/** Document vers lequel pointe une opération rapprochée (facture, dépense ou achat), s'il y en a un. */
export function bankLinkTarget(line: BankLinkState): { kind: BankLinkedDoc; id: string } | undefined {
  if (line.status !== 'matched') return undefined;
  if (line.matchKind === 'invoice' && line.invoiceId) return { kind: 'invoice', id: line.invoiceId };
  if (line.matchKind === 'expense' && line.expenseId) return { kind: 'expense', id: line.expenseId };
  if (line.matchKind === 'purchase' && line.purchaseId) return { kind: 'purchase', id: line.purchaseId };
  return undefined;
}

/**
 * État lu de l'opération : rapprochée d'un document supprimé depuis, elle se lit « à traiter » (sans cible).
 * Calcul à la lecture, rien n'est écrit : si la suppression est annulée (ou arrive d'un autre appareil
 * dans le désordre), le rapprochement réapparaît tel quel.
 */
export function resolveBankLink<T extends BankLinkState>(line: T, isDeleted: (kind: BankLinkedDoc, id: string) => boolean): T {
  const target = bankLinkTarget(line);
  if (!target || !isDeleted(target.kind, target.id)) return line;
  return { ...line, status: 'new', matchKind: undefined, invoiceId: undefined, expenseId: undefined, purchaseId: undefined, paymentAt: undefined };
}

export interface OpenInvoice { id: string; number: string; clientName: string; remainingCents: number; issuedAt: string }
export interface KnownExpense { id: string; date: string; amountCents: number; supplier: string }
export interface KnownPurchase { id: string; date: string; amountCents: number; supplier: string; number: string }

export type BankProposal =
  | { kind: 'invoice'; invoiceId: string; sure: boolean }
  | { kind: 'payout'; source: 'eshop' | 'card'; sure: true }
  /** Stand partagé : reversement à une partenaire (débit) ou remboursement reçu d'elle (crédit). */
  | { kind: 'stand'; ref: string; direction: 'payout' | 'refund'; sure: boolean }
  | { kind: 'expense'; expenseId: string; sure: boolean }
  | { kind: 'purchase'; purchaseId: string; sure: boolean }
  | { kind: 'new_expense'; category: ExpenseCategory; supplier: string; sure: false }
  | { kind: 'urssaf'; sure: true }
  | { kind: 'internal'; sure: false };

/** Relevé de stand partagé à régler : `amountCents` > 0 = l'atelier verse, < 0 = la partenaire rembourse. */
export interface OpenStandStatement { ref: string; partnerName: string; amountCents: number; date: string }

export interface MatchContext {
  invoices: OpenInvoice[];
  expenses: KnownExpense[];
  purchases: KnownPurchase[];
  stand?: OpenStandStatement[];
}

/** Le libellé contient-il un mot (≥ 3 lettres) du nom ? */
function namesParty(label: string, name: string): boolean {
  const l = normLabel(label).replace(/[^A-Z0-9 ]/g, ' ');
  return normLabel(name).split(/[^A-Z]+/).filter((w) => w.length >= 3).some((w) => new RegExp(`\\b${w}\\b`).test(l));
}

/** Relevé de stand du même montant (sens compris), au plus tôt à la date du salon ; celui qui cite la partenaire d'abord. */
function pickStand(line: StatementLine, ctx: MatchContext, used: Set<string>): BankProposal | undefined {
  const cands = (ctx.stand ?? []).filter((s) => !used.has(s.ref) && s.amountCents === -line.amountCents && s.date <= line.date);
  const named = cands.filter((s) => namesParty(line.label, s.partnerName));
  const pick = named[0] ?? (cands.length === 1 ? cands[0] : undefined);
  if (!pick) return undefined;
  used.add(pick.ref);
  return { kind: 'stand', ref: pick.ref, direction: line.amountCents < 0 ? 'payout' : 'refund', sure: named.length === 1 };
}

/** Le libellé contient-il le nom du client ou le numéro de facture ? */
function mentions(label: string, inv: OpenInvoice): boolean {
  const l = normLabel(label).replace(/[^A-Z0-9 ]/g, ' ');
  const num = normLabel(inv.number).replace(/[^A-Z0-9]/g, '');
  if (num.length >= 4 && l.replace(/ /g, '').includes(num)) return true;
  const words = normLabel(inv.clientName).split(/[^A-Z]+/).filter((w) => w.length >= 3);
  return words.some((w) => new RegExp(`\\b${w}\\b`).test(l));
}

/**
 * Propositions pour un lot d'opérations, chaque facture / dépense / achat n'étant proposé qu'une fois.
 * Crédits : facture dont le reste dû vaut le montant (sûre si une seule, ou si le libellé cite le client ou le numéro),
 * versement d'une plateforme ou d'un terminal (ventes déjà comptées). Débits : URSSAF, dépense ou achat déjà saisis
 * du même montant à ± 7 jours, sinon catégorie devinée.
 */
export function proposeBankMatches(lines: (StatementLine & { id: string })[], ctx: MatchContext): Map<string, BankProposal> {
  const out = new Map<string, BankProposal>();
  const usedInv = new Set<string>();
  const usedExp = new Set<string>();
  const usedPur = new Set<string>();
  const usedStand = new Set<string>();
  const near = (a: string, b: string, days: number) => Math.abs(diffDays(a, b)) <= days;
  for (const line of [...lines].sort((a, b) => a.date.localeCompare(b.date))) {
    const label = normLabel(line.label);
    if (line.amountCents > 0) {
      const cands = ctx.invoices.filter((i) => !usedInv.has(i.id) && i.remainingCents === line.amountCents && i.issuedAt <= line.date);
      const named = cands.filter((i) => mentions(line.label, i));
      const pick = named[0] ?? (cands.length === 1 ? cands[0] : undefined);
      if (pick) {
        usedInv.add(pick.id);
        out.set(line.id, { kind: 'invoice', invoiceId: pick.id, sure: named.length === 1 || (cands.length === 1 && named.length === 0 && has(label, [/\bVIR/])) });
        continue;
      }
      const standIn = pickStand(line, ctx, usedStand);
      if (standIn) { out.set(line.id, standIn); continue; }
      if (has(label, ESHOP_PAYOUT)) { out.set(line.id, { kind: 'payout', source: 'eshop', sure: true }); continue; }
      if (has(label, CARD_PAYOUT)) { out.set(line.id, { kind: 'payout', source: 'card', sure: true }); continue; }
      if (cands.length > 1) { const first = cands.sort((a, b) => a.issuedAt.localeCompare(b.issuedAt))[0]!; usedInv.add(first.id); out.set(line.id, { kind: 'invoice', invoiceId: first.id, sure: false }); }
      continue;
    }
    const amount = -line.amountCents;
    if (has(label, URSSAF)) { out.set(line.id, { kind: 'urssaf', sure: true }); continue; }
    const standOut = pickStand(line, ctx, usedStand);
    if (standOut) { out.set(line.id, standOut); continue; }
    const exp = ctx.expenses.filter((e) => !usedExp.has(e.id) && e.amountCents === amount && near(e.date, line.date, 7)).sort((a, b) => Math.abs(diffDays(a.date, line.date)) - Math.abs(diffDays(b.date, line.date)))[0];
    if (exp) { usedExp.add(exp.id); out.set(line.id, { kind: 'expense', expenseId: exp.id, sure: true }); continue; }
    const pur = ctx.purchases.filter((p) => !usedPur.has(p.id) && p.amountCents === amount && near(p.date, line.date, 10)).sort((a, b) => Math.abs(diffDays(a.date, line.date)) - Math.abs(diffDays(b.date, line.date)))[0];
    if (pur) { usedPur.add(pur.id); out.set(line.id, { kind: 'purchase', purchaseId: pur.id, sure: true }); continue; }
    if (has(label, INTERNAL)) { out.set(line.id, { kind: 'internal', sure: false }); continue; }
    const category = guessCategory(line.label);
    if (category) out.set(line.id, { kind: 'new_expense', category, supplier: counterpartyOf(line.label), sure: false });
  }
  return out;
}
