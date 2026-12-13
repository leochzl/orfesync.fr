/**
 * Stand partagé (docs/14_STAND_PARTAGE.md) : plusieurs créatrices sur un même stand de salon, une seule caisse tenue
 * par l'atelier. Calculs purs : répartition d'une remise, des frais du stand, relevé de fin de salon par partenaire,
 * bilan du stand. Montants en centimes, pourcentages en points de base (1 / 10 000 : 175 = 1,75 %).
 */
import type { PaymentMethod } from '@orfesync/stock';

type Cents = number;

/** Créatrice « atelier » (celle qui tient la caisse) ; les partenaires ont leur propre id. */
export const ME = 'me';

/** Mode de répartition des frais partagés du stand. */
export type FeeSplit = 'equal' | 'prorata' | 'fixed';

export interface StandFee {
  label: string;
  amountCents: Cents;
  /** Frais propre à l'atelier (repas, transport) : non partagé. */
  mine?: boolean;
  /** Frais avancé par une partenaire (id) : partagé quand même, puis remboursé sur son relevé. */
  paidBy?: string;
}

export interface StandPartnerTerms {
  id: string;
  /** Part fixe des frais (mode `fixed`), en points de base. */
  shareBp?: number;
  /** Commission de l'atelier sur ses ventes, en points de base. */
  commissionBp?: number;
  /** Frais de terminal répercutés sur ses ventes par carte, en points de base. */
  cardFeeBp?: number;
}

/** Une vente (ligne de ticket, après remise) attribuée à une créatrice. */
export interface StandSale {
  creator: string;
  netCents: Cents;
  method: PaymentMethod;
}

/**
 * Répartit un total sur des lignes au prorata de leurs prix, en centimes entiers : la somme des parts vaut exactement
 * le total ; le reste d'arrondi va aux lignes les plus chères (à prix égal, à la première).
 */
export function splitProrata(prices: number[], total: Cents): Cents[] {
  if (!prices.length) return [];
  const sum = prices.reduce((s, p) => s + p, 0);
  if (sum <= 0) return prices.map((_, i) => (i === 0 ? total : 0));
  const parts = prices.map((p) => Math.floor((p * total) / sum));
  let rest = total - parts.reduce((s, p) => s + p, 0);
  const order = prices.map((p, i) => [p, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) parts[order[k]!]! += 1;
  return parts;
}

/** Les parts fixes (points de base) des partenaires laissent-elles une part ≥ 0 à l'atelier ? Renvoie la part de l'atelier ou une erreur. */
export function workshopShareBp(partners: StandPartnerTerms[]): { bp: number } | { error: string } {
  const used = partners.reduce((s, p) => s + Math.max(0, p.shareBp ?? 0), 0);
  if (used > 10_000) return { error: `Les parts des partenaires dépassent 100 % (${(used / 100).toLocaleString('fr-FR')} %).` };
  return { bp: 10_000 - used };
}

export interface FeeSplitResult {
  /** Part des frais partagés de chaque créatrice (atelier compris, clé `ME`). */
  share: Record<string, Cents>;
  /** Frais avancés par chaque partenaire. */
  advanced: Record<string, Cents>;
  /** Frais propres à l'atelier (non partagés). */
  mineCents: Cents;
  /** Total des frais partagés. */
  sharedCents: Cents;
  /** Charge réelle de l'atelier : sa part + ses frais propres. */
  workshopCostCents: Cents;
}

/**
 * Répartit les frais du stand entre l'atelier (`ME`) et ses partenaires :
 * - `equal` : à parts égales entre toutes les créatrices ;
 * - `prorata` : selon le chiffre d'affaires de chacune (à parts égales s'il n'y a encore aucune vente) ;
 * - `fixed` : parts fixes des partenaires (points de base), le reste à l'atelier.
 * Le reste d'arrondi au centime revient à l'atelier. Un frais `mine` n'est pas partagé.
 */
export function splitFees(input: {
  fees: StandFee[];
  partners: StandPartnerTerms[];
  split: FeeSplit;
  salesByCreator?: Record<string, Cents>;
}): FeeSplitResult {
  const creators = [ME, ...input.partners.map((p) => p.id)];
  const share: Record<string, Cents> = Object.fromEntries(creators.map((c) => [c, 0]));
  const advanced: Record<string, Cents> = Object.fromEntries(input.partners.map((p) => [p.id, 0]));
  let mineCents = 0;
  let sharedCents = 0;
  let weights: number[];
  if (input.split === 'fixed') {
    const ws = workshopShareBp(input.partners);
    if ('error' in ws) throw new Error(ws.error);
    weights = [ws.bp, ...input.partners.map((p) => Math.max(0, p.shareBp ?? 0))];
  } else if (input.split === 'prorata') {
    weights = creators.map((c) => Math.max(0, input.salesByCreator?.[c] ?? 0));
    if (weights.every((w) => w === 0)) weights = creators.map(() => 1);
  } else {
    weights = creators.map(() => 1);
  }
  for (const fee of input.fees) {
    if (fee.paidBy && fee.paidBy !== ME && fee.paidBy in advanced) advanced[fee.paidBy]! += fee.amountCents;
    if (fee.mine) {
      mineCents += fee.amountCents;
      continue;
    }
    sharedCents += fee.amountCents;
    const parts = creators.map((_, i) => Math.floor((fee.amountCents * weights[i]!) / weights.reduce((s, w) => s + w, 0)));
    parts[0]! += fee.amountCents - parts.reduce((s, p) => s + p, 0);
    creators.forEach((c, i) => (share[c]! += parts[i]!));
  }
  return { share, advanced, mineCents, sharedCents, workshopCostCents: share[ME]! + mineCents };
}

export interface StandStatement {
  partnerId: string;
  salesCents: Cents;
  count: number;
  byMethod: Partial<Record<PaymentMethod, Cents>>;
  commissionCents: Cents;
  cardFeeCents: Cents;
  feeShareCents: Cents;
  advancedCents: Cents;
  cashHandedCents: Cents;
  /** Ce que l'atelier doit verser à la partenaire (< 0 : ce qu'elle doit à l'atelier). */
  netCents: Cents;
}

/**
 * Relevé de fin de salon d'une partenaire : ses ventes (par mode), moins la commission de l'atelier, les frais de carte
 * répercutés et sa part des frais du stand, plus les frais qu'elle a avancés, moins les espèces déjà remises sur place.
 */
export function standStatement(input: {
  partner: StandPartnerTerms;
  sales: StandSale[];
  fees: FeeSplitResult;
  cashHandedCents?: Cents;
}): StandStatement {
  const id = input.partner.id;
  const mine = input.sales.filter((s) => s.creator === id);
  const byMethod: Partial<Record<PaymentMethod, Cents>> = {};
  for (const s of mine) byMethod[s.method] = (byMethod[s.method] ?? 0) + s.netCents;
  const salesCents = mine.reduce((n, s) => n + s.netCents, 0);
  const commissionCents = Math.round((salesCents * (input.partner.commissionBp ?? 0)) / 10_000);
  const cardFeeCents = Math.round(((byMethod.card ?? 0) * (input.partner.cardFeeBp ?? 0)) / 10_000);
  const feeShareCents = input.fees.share[id] ?? 0;
  const advancedCents = input.fees.advanced[id] ?? 0;
  const cashHandedCents = Math.max(0, input.cashHandedCents ?? 0);
  return {
    partnerId: id,
    salesCents,
    count: mine.length,
    byMethod,
    commissionCents,
    cardFeeCents,
    feeShareCents,
    advancedCents,
    cashHandedCents,
    netCents: salesCents - commissionCents - cardFeeCents - feeShareCents + advancedCents - cashHandedCents,
  };
}

export interface StandSummary {
  totalCents: Cents;
  count: number;
  averageCents: Cents;
  byCreator: Record<string, { count: number; revenueCents: Cents; averageCents: Cents }>;
}

/** Bilan du stand : total, nombre de pièces, panier moyen (par pièce), ventes par créatrice. */
export function standSummary(sales: StandSale[], creators: string[] = []): StandSummary {
  const byCreator: StandSummary['byCreator'] = Object.fromEntries(creators.map((c) => [c, { count: 0, revenueCents: 0, averageCents: 0 }]));
  for (const s of sales) {
    const c = (byCreator[s.creator] ??= { count: 0, revenueCents: 0, averageCents: 0 });
    c.count++;
    c.revenueCents += s.netCents;
  }
  for (const c of Object.values(byCreator)) c.averageCents = c.count ? Math.round(c.revenueCents / c.count) : 0;
  const totalCents = sales.reduce((n, s) => n + s.netCents, 0);
  return { totalCents, count: sales.length, averageCents: sales.length ? Math.round(totalCents / sales.length) : 0, byCreator };
}
