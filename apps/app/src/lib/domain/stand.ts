/**
 * Stand partagé (docs/14_STAND_PARTAGE.md) : partenaires d'un salon, leurs pièces (hors stock), répartition des frais,
 * relevés de fin de salon (figés une fois envoyés, rectificatif si un ticket change ensuite), règlement.
 * Les calculs purs sont dans `@orfesync/consignment` (stand.ts). Version 1 : tout reste sur l'appareil de l'atelier.
 */
import { ME, splitFees, splitProrata, standStatement, standSummary, type FeeSplitResult, type StandSale, type StandStatement } from '@orfesync/consignment';
import type { PaymentMethod } from '@orfesync/stock';
import type { Client, Fair, FairPartner, InvoiceRecord, LocalStore, NewRecord, PartnerItem, StandStatementRecord, Workshop } from '@orfesync/db-local';
import { parseAmount, VAT_PARAMS } from '@orfesync/finance';
import { saveDraft } from './invoices';

export { ME };

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);

export const isShared = (f: Pick<Fair, 'partners'> | undefined): boolean => !!f?.partners?.length;

export const FEE_SPLIT_LABEL: Record<NonNullable<Fair['feeSplit']>, string> = {
  equal: 'À parts égales',
  prorata: 'Au prorata des ventes',
  fixed: 'Parts fixées',
};

/** Pourcentage saisi (« 1,75 ») → points de base (175). */
export const pctToBp = (s: string): number | undefined => {
  const t = s.trim().replace(',', '.').replace('%', '');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) : undefined;
};
export const bpToPct = (bp: number | undefined): string => (bp ? (bp / 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : '');

/** Nom d'une créatrice du stand (`ME` = l'atelier). */
export function creatorName(fair: Fair | undefined, creator: string, workshop = 'Moi'): string {
  if (creator === ME) return workshop;
  return fair?.partners?.find((p) => p.id === creator)?.name ?? 'Partenaire';
}

async function patchFair(store: LocalStore, fairId: string, f: (fair: Fair) => Partial<Fair>) {
  const fair = store.get('fairs', fairId);
  if (!fair) throw new Error('Salon introuvable.');
  await store.update('fairs', fairId, f(fair));
}

function hasSales(store: LocalStore, fairId: string, partnerId: string) {
  return store.all('posSales').some((s) => s.fairId === fairId && !s.deletedAt && (s.partnerLines ?? []).some((l) => l.partnerId === partnerId));
}

// ------------------------------------------------------------------ partenaires

export type PartnerInput = Pick<FairPartner, 'name'> & Partial<Pick<FairPartner, 'id' | 'email' | 'siret' | 'shareBp' | 'commissionBp' | 'cardFeeBp'>>;

/** Ajoute ou modifie une partenaire du stand (même id = même partenaire d'un salon à l'autre). */
export async function savePartner(store: LocalStore, fairId: string, input: PartnerInput): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error('Nom de la partenaire obligatoire.');
  const id = input.id ?? newId();
  const clean = {
    name,
    email: input.email?.trim() || undefined,
    siret: input.siret?.replace(/\s+/g, '') || undefined,
    shareBp: input.shareBp || undefined,
    commissionBp: input.commissionBp || undefined,
    cardFeeBp: input.cardFeeBp || undefined,
  };
  await patchFair(store, fairId, (f) => {
    if (f.status === 'closed') throw new Error('Salon clos.');
    const list = f.partners ?? [];
    const prev = list.find((p) => p.id === id);
    const next: FairPartner = prev ? { ...prev, ...clean } : { id, items: [], ...clean };
    return { partners: prev ? list.map((p) => (p.id === id ? next : p)) : [...list, next] };
  });
  return id;
}

/** Retire une partenaire du stand : refusé si des tickets portent déjà ses ventes. */
export async function removePartner(store: LocalStore, fairId: string, partnerId: string) {
  if (hasSales(store, fairId, partnerId)) throw new Error('Des ventes de cette partenaire sont déjà encaissées : annulez d’abord les tickets.');
  await patchFair(store, fairId, (f) => ({
    partners: (f.partners ?? []).filter((p) => p.id !== partnerId),
    fees: f.fees.map((x) => (x.paidBy === partnerId ? { ...x, paidBy: undefined } : x)),
  }));
}

export async function setFeeSplit(store: LocalStore, fairId: string, split: NonNullable<Fair['feeSplit']>) {
  await patchFair(store, fairId, () => ({ feeSplit: split }));
}

export async function setCashHanded(store: LocalStore, fairId: string, partnerId: string, cents: number | undefined) {
  await patchFair(store, fairId, (f) => ({ partners: (f.partners ?? []).map((p) => (p.id === partnerId ? { ...p, cashHandedCents: cents && cents > 0 ? cents : undefined } : p)) }));
}

/** Carnet : partenaires des autres salons (version la plus récente de chacune), pour « Mêmes partenaires que… ». */
export function knownPartners(store: LocalStore, exceptFairId?: string): FairPartner[] {
  const out = new Map<string, FairPartner>();
  const fairs = store.all('fairs').filter((f) => !f.deletedAt && f.id !== exceptFairId).sort((a, b) => a.startDate.localeCompare(b.startDate));
  for (const f of fairs) for (const p of f.partners ?? []) out.set(p.id, p);
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** Salons précédents qui avaient des partenaires (plus récent d'abord). */
export const fairsWithPartners = (store: LocalStore, exceptFairId?: string) =>
  store.all('fairs').filter((f) => !f.deletedAt && f.id !== exceptFairId && isShared(f)).sort((a, b) => b.startDate.localeCompare(a.startDate));

/** Reprend des partenaires (coordonnées et conditions, sans leurs pièces ni espèces) ; celles déjà présentes sont gardées. */
export async function addKnownPartners(store: LocalStore, fairId: string, partners: FairPartner[]) {
  await patchFair(store, fairId, (f) => {
    const list = f.partners ?? [];
    const fresh = partners.filter((p) => !list.some((x) => x.id === p.id)).map(({ items: _i, cashHandedCents: _c, ...p }) => ({ ...p, items: [] }));
    return { partners: [...list, ...fresh] };
  });
}

// ------------------------------------------------------------------ pièces des partenaires

/** Cellules d'une ligne : « ; », tabulation ou « | » ; sinon CSV à virgules avec guillemets (« "12,50" »). */
function splitCells(line: string): string[] {
  if (/\t|;|\|/.test(line)) return line.split(/\t|;|\|/).map((c) => c.trim());
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') { if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted; }
    else if (ch === ',' && !quoted) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/**
 * Liste collée (tableur, e-mail) → pièces. Une ligne = une pièce : « libellé ; prix ; quantité ; référence »,
 * séparateur « ; », tabulation, « | » ou virgule (fichier CSV). Le prix peut être en dernier s'il n'y a que deux colonnes. Lignes sans prix ignorées.
 */
export function parsePartnerItems(text: string): { items: Omit<PartnerItem, 'id'>[]; skipped: string[] } {
  const items: Omit<PartnerItem, 'id'>[] = [];
  const skipped: string[] = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const cells = splitCells(line);
    const label = cells[0] ?? '';
    const price = parseAmount(cells[1] ?? '');
    if (!label || price === undefined || price < 0 || /^(libell|désignation|designation|article|pi[eè]ce)/i.test(label)) {
      if (!/^(libell|désignation|designation|article|pi[eè]ce)/i.test(label)) skipped.push(line);
      continue;
    }
    const qty = Math.max(1, Math.round(Number((cells[2] ?? '').replace(',', '.')) || 1));
    const ref = cells[3]?.trim();
    items.push({ label, priceCents: price, qty, ...(ref ? { ref } : {}) });
  }
  return { items, skipped };
}

/** Ajoute des pièces à la liste d'une partenaire. */
export async function addPartnerItems(store: LocalStore, fairId: string, partnerId: string, items: Omit<PartnerItem, 'id'>[]) {
  await patchFair(store, fairId, (f) => ({
    partners: (f.partners ?? []).map((p) => (p.id === partnerId ? { ...p, items: [...p.items, ...items.map((i) => ({ ...i, id: newId() }))] } : p)),
  }));
}

export async function updatePartnerItem(store: LocalStore, fairId: string, partnerId: string, itemId: string, patch: Partial<Omit<PartnerItem, 'id'>>) {
  await patchFair(store, fairId, (f) => ({
    partners: (f.partners ?? []).map((p) => (p.id === partnerId ? { ...p, items: p.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) } : p)),
  }));
}

/** Retire une pièce de la liste : refusé si elle a déjà été vendue (le ticket la cite). */
export async function removePartnerItem(store: LocalStore, fairId: string, partnerId: string, itemId: string) {
  if (store.all('posSales').some((s) => s.fairId === fairId && !s.deletedAt && (s.partnerLines ?? []).some((l) => l.itemId === itemId))) {
    throw new Error('Cette pièce figure sur un ticket : elle reste dans la liste.');
  }
  await patchFair(store, fairId, (f) => ({ partners: (f.partners ?? []).map((p) => (p.id === partnerId ? { ...p, items: p.items.filter((i) => i.id !== itemId) } : p)) }));
}

/** Pièces d'une partenaire avec la quantité vendue et restante. */
export function partnerStock(store: LocalStore, fair: Fair, partnerId: string) {
  const sold = new Map<string, number>();
  for (const s of store.all('posSales')) {
    if (s.fairId !== fair.id || s.deletedAt || s.cancelledAt) continue;
    for (const l of s.partnerLines ?? []) if (l.itemId) sold.set(l.itemId, (sold.get(l.itemId) ?? 0) + 1);
  }
  const p = fair.partners?.find((x) => x.id === partnerId);
  return (p?.items ?? []).map((item) => ({ item, sold: sold.get(item.id) ?? 0, left: Math.max(0, item.qty - (sold.get(item.id) ?? 0)) }));
}

// ------------------------------------------------------------------ ventes, frais, relevés

/** Ventes du salon (tickets non annulés), ligne par ligne, attribuées à leur créatrice, montants après remise. */
export function standSales(store: LocalStore, fair: Fair): (StandSale & { ticket: string; at: string; label: string })[] {
  const out: (StandSale & { ticket: string; at: string; label: string })[] = [];
  const sales = store.all('posSales').filter((s) => s.fairId === fair.id && !s.deletedAt && !s.cancelledAt).sort((a, b) => a.at.localeCompare(b.at));
  for (const s of sales) {
    const shares = splitProrata(s.lines.map((l) => l.priceCents), s.totalCents);
    s.lines.forEach((l, i) => out.push({ creator: ME, netCents: shares[i]!, method: s.method, ticket: s.number, at: s.at, label: l.label }));
    for (const l of s.partnerLines ?? []) out.push({ creator: l.partnerId, netCents: l.netCents, method: s.method, ticket: s.number, at: s.at, label: l.label });
  }
  return out;
}

export function standFees(store: LocalStore, fair: Fair, sales = standSales(store, fair)): FeeSplitResult {
  const byCreator: Record<string, number> = {};
  for (const s of sales) byCreator[s.creator] = (byCreator[s.creator] ?? 0) + s.netCents;
  try {
    return splitFees({ fees: fair.fees, partners: fair.partners ?? [], split: fair.feeSplit ?? 'equal', salesByCreator: byCreator });
  } catch {
    // Parts fixées incohérentes (> 100 %) : on retombe sur les parts égales en attendant la correction (signalée à l'écran).
    return splitFees({ fees: fair.fees, partners: fair.partners ?? [], split: 'equal', salesByCreator: byCreator });
  }
}

/** Part des frais à la charge de l'atelier (bilan « Mon salon ») : tous les frais si le stand n'est pas partagé. */
export function workshopFeesCents(store: LocalStore, fair: Fair): number {
  if (!isShared(fair)) return fair.fees.reduce((n, x) => n + x.amountCents, 0);
  return standFees(store, fair).workshopCostCents;
}

export function standReport(store: LocalStore, fair: Fair) {
  const sales = standSales(store, fair);
  return { sales, summary: standSummary(sales, [ME, ...(fair.partners ?? []).map((p) => p.id)]), fees: standFees(store, fair, sales) };
}

/** Relevé calculé maintenant (non figé) d'une partenaire. */
export function currentStatement(store: LocalStore, fair: Fair, partnerId: string): StandStatement {
  const partner = fair.partners?.find((p) => p.id === partnerId);
  if (!partner) throw new Error('Partenaire introuvable.');
  const sales = standSales(store, fair);
  return standStatement({ partner, sales, fees: standFees(store, fair, sales), cashHandedCents: partner.cashHandedCents });
}

const sameStatement = (a: StandStatement, b: StandStatement) => JSON.stringify(a) === JSON.stringify(b);

export function latestRecord(fair: Fair, partnerId: string): StandStatementRecord | undefined {
  return (fair.statements ?? []).filter((r) => r.partnerId === partnerId).sort((a, b) => b.version - a.version)[0];
}

export interface StatementState {
  current: StandStatement;
  last?: StandStatementRecord;
  /** Le relevé envoyé ne correspond plus aux ventes (ticket annulé, frais modifié…) : un rectificatif est à envoyer. */
  changed: boolean;
  settled: boolean;
}

export function statementState(store: LocalStore, fair: Fair, partnerId: string): StatementState {
  const current = currentStatement(store, fair, partnerId);
  const last = latestRecord(fair, partnerId);
  const changed = !!last && !sameStatement(last.statement, current);
  return { current, ...(last ? { last } : {}), changed, settled: !!last?.settledAt && !changed };
}

/**
 * Fige le relevé actuel : nouvelle version si rien n'est figé ou si les chiffres ont changé depuis (rectificatif) ;
 * sinon renvoie la version figée. Un relevé figé n'est jamais modifié, sauf ses dates d'envoi et de règlement.
 */
export async function freezeStatement(store: LocalStore, fairId: string, partnerId: string): Promise<StandStatementRecord> {
  const fair = store.get('fairs', fairId);
  if (!fair) throw new Error('Salon introuvable.');
  const st = statementState(store, fair, partnerId);
  if (st.last && !st.changed) return st.last;
  const rec: StandStatementRecord = { partnerId, version: (st.last?.version ?? 0) + 1, at: new Date().toISOString(), statement: st.current };
  await store.update('fairs', fairId, { statements: [...(fair.statements ?? []), rec] });
  return rec;
}

async function patchRecord(store: LocalStore, fairId: string, partnerId: string, version: number, patch: Partial<StandStatementRecord>) {
  await patchFair(store, fairId, (f) => ({ statements: (f.statements ?? []).map((r) => (r.partnerId === partnerId && r.version === version ? { ...r, ...patch } : r)) }));
}

export const markStatementSent = (store: LocalStore, fairId: string, partnerId: string, version: number, to: string) =>
  patchRecord(store, fairId, partnerId, version, { sentAt: new Date().toISOString(), sentTo: to });

/** Relevé réglé (versement fait ou reçu) : fige d'abord si besoin. */
export async function settleStatement(store: LocalStore, fairId: string, partnerId: string, d: { date: string; method: PaymentMethod }) {
  const rec = await freezeStatement(store, fairId, partnerId);
  await patchRecord(store, fairId, partnerId, rec.version, { settledAt: d.date, settledMethod: d.method });
}

export async function unsettleStatement(store: LocalStore, fairId: string, partnerId: string) {
  const fair = store.get('fairs', fairId);
  const rec = fair && latestRecord(fair, partnerId);
  if (rec) await patchRecord(store, fairId, partnerId, rec.version, { settledAt: undefined, settledMethod: undefined });
}

/** Partenaires dont le relevé n'est pas réglé (pour la clôture du salon). */
export function unsettledPartners(store: LocalStore, fair: Fair): FairPartner[] {
  return (fair.partners ?? []).filter((p) => {
    const st = statementState(store, fair, p.id);
    return !st.settled && (st.current.netCents !== 0 || st.current.count > 0);
  });
}

/** Relevés à régler, pour le relevé bancaire : montant figé s'il y en a un, sinon le montant actuel. */
export function openStandStatements(store: LocalStore) {
  return store.all('fairs').filter((f) => !f.deletedAt && isShared(f)).flatMap((f) =>
    (f.partners ?? []).flatMap((p) => {
      const st = statementState(store, f, p.id);
      if (st.settled) return [];
      const amountCents = (st.changed || !st.last ? st.current : st.last.statement).netCents;
      return amountCents ? [{ ref: `${f.id}:${p.id}`, partnerName: p.name, amountCents, date: f.startDate, fairName: f.name }] : [];
    }));
}

/** Encaissé pour le compte des partenaires sur l'année (hors recettes), par salon et partenaire. */
export function collectedForPartners(store: LocalStore, year: number) {
  const rows = new Map<string, { fairId: string; fairName: string; partnerName: string; cents: number; count: number }>();
  for (const s of store.all('posSales')) {
    if (s.deletedAt || s.cancelledAt || !s.partnerLines?.length || !s.at.startsWith(String(year))) continue;
    const fair = s.fairId ? store.get('fairs', s.fairId) : undefined;
    for (const l of s.partnerLines) {
      const key = `${s.fairId}:${l.partnerId}`;
      const r = rows.get(key) ?? { fairId: s.fairId ?? '', fairName: fair?.name ?? 'Salon', partnerName: creatorName(fair, l.partnerId), cents: 0, count: 0 };
      r.cents += l.netCents;
      r.count++;
      rows.set(key, r);
    }
  }
  return [...rows.values()].sort((a, b) => a.fairName.localeCompare(b.fairName, 'fr') || a.partnerName.localeCompare(b.partnerName, 'fr'));
}

// ------------------------------------------------------------------ étiquettes provisoires

/** Préfixe de référence d'une partenaire : initiales en capitales (« Atelier Corail » → « AC »), 2 à 4 lettres. */
export function partnerRefPrefix(name: string): string {
  const words = name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const initials = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? 'P').slice(0, 3);
  return initials.slice(0, 4).padEnd(2, 'X');
}

/**
 * Donne une référence aux pièces d'une partenaire qui n'en ont pas (« AC-01 »…), pour imprimer des étiquettes QR
 * provisoires lues par la caisse. Jamais la même qu'une pièce de l'atelier ou qu'une autre pièce du salon.
 */
export async function ensurePartnerRefs(store: LocalStore, fairId: string, partnerId: string): Promise<number> {
  const fair = store.get('fairs', fairId);
  const partner = fair?.partners?.find((p) => p.id === partnerId);
  if (!fair || !partner) throw new Error('Partenaire introuvable.');
  const missing = partner.items.filter((i) => !i.ref?.trim());
  if (!missing.length) return 0;
  const taken = new Set<string>([
    ...store.all('pieces').filter((p) => !p.deletedAt).map((p) => p.ref.toUpperCase()),
    ...(fair.partners ?? []).flatMap((p) => p.items.map((i) => (i.ref ?? '').toUpperCase())).filter(Boolean),
  ]);
  const prefix = partnerRefPrefix(partner.name);
  const refs = new Map<string, string>();
  let n = 1;
  for (const item of missing) {
    let ref: string;
    do ref = `${prefix}-${String(n++).padStart(2, '0')}`; while (taken.has(ref));
    taken.add(ref);
    refs.set(item.id, ref);
  }
  await patchFair(store, fairId, (f) => ({
    partners: (f.partners ?? []).map((p) => (p.id === partnerId ? { ...p, items: p.items.map((i) => (refs.has(i.id) ? { ...i, ref: refs.get(i.id) } : i)) } : p)),
  }));
  return refs.size;
}

// ------------------------------------------------------------------ facture de la commission

/** Facture de commission liée (ignorée si supprimée). */
export function commissionInvoice(store: LocalStore, partner: Pick<FairPartner, 'commissionInvoiceId'>): InvoiceRecord | undefined {
  const inv = partner.commissionInvoiceId ? store.get('invoices', partner.commissionInvoiceId) : undefined;
  return inv && !inv.deletedAt ? inv : undefined;
}

/** Fiche client de la partenaire : celle déjà liée, sinon une boutique au même SIRET, e-mail ou nom, sinon une nouvelle. */
async function partnerClient(store: LocalStore, partner: FairPartner): Promise<Client> {
  const linked = partner.clientId ? store.get('clients', partner.clientId) : undefined;
  if (linked && !linked.deletedAt) return linked;
  const norm = (s?: string) => (s ?? '').trim().toLowerCase();
  const found = store.all('clients').find((c) => !c.deletedAt && (
    (partner.siret && c.siret?.replace(/\s+/g, '') === partner.siret) ||
    (partner.email && norm(c.email) === norm(partner.email)) ||
    (c.kind === 'b2b' && norm(c.name) === norm(partner.name))));
  if (found) return found;
  return store.insert('clients', { kind: 'b2b', name: partner.name, ...(partner.email ? { email: partner.email } : {}), ...(partner.siret ? { siret: partner.siret } : {}) } as NewRecord<Client>);
}

/**
 * Prépare la facture de la commission (brouillon, nature « Prestation ») pour qu'elle entre dans les recettes.
 * Montant = commission du relevé, TTC si l'atelier est assujetti à la TVA (le prix HT est recalculé au taux par défaut).
 * Renvoie le brouillon existant s'il y en a déjà un ; le met à jour s'il est encore en brouillon.
 */
export async function draftCommissionInvoice(store: LocalStore, fairId: string, partnerId: string, w: Pick<Workshop, 'vatRegime'>): Promise<InvoiceRecord> {
  const fair = store.get('fairs', fairId);
  const partner = fair?.partners?.find((p) => p.id === partnerId);
  if (!fair || !partner) throw new Error('Partenaire introuvable.');
  const commission = currentStatement(store, fair, partnerId).commissionCents;
  if (commission <= 0) throw new Error('Aucune commission sur ses ventes.');
  const existing = commissionInvoice(store, partner);
  if (existing && existing.status !== 'draft') return existing;
  const client = await partnerClient(store, partner);
  const unit = w.vatRegime === 'assujetti' ? Math.round((commission * 100) / (100 + VAT_PARAMS.defaultRatePct)) : commission;
  const pct = bpToPct(partner.commissionBp);
  const draft = {
    kind: 'invoice' as const,
    clientId: client.id,
    lines: [{ label: `Commission ${pct ? `${pct} % ` : ''}sur ventes encaissées pour votre compte · ${fair.name}`, nature: 'service' as const, qty: 1, unitPriceCents: unit }],
    note: 'Commission retenue sur le reversement du relevé de stand partagé.',
  };
  const rec = await saveDraft(store, existing?.id, draft);
  if (partner.commissionInvoiceId !== rec.id || partner.clientId !== client.id) {
    await patchFair(store, fairId, (f) => ({ partners: (f.partners ?? []).map((p) => (p.id === partnerId ? { ...p, clientId: client.id, commissionInvoiceId: rec.id } : p)) }));
  }
  return rec;
}
