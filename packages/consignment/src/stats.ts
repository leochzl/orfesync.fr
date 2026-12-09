import { activeDeclarations } from './consignment';
import type { Consignment, FairSale, FairSummary, SaleDeclaration, SalesRate, SalesRateLine } from './types';

const bump = (rec: Record<string, SalesRateLine>, key: string, sold: boolean): void => {
  const line = (rec[key] ??= { deposited: 0, sold: 0, rate: 0 });
  line.deposited++;
  if (sold) line.sold++;
};

/**
 * Taux de vente (vendues / déposées) par boutique et par modèle. Les dépôts en brouillon ou annulés
 * ne comptent pas. Une pièce est vendue si une déclaration active la concerne dans CE dépôt.
 * `modelOf(pieceId)` donne le modèle ; `undefined` → pièce ignorée pour le taux par modèle.
 */
export function salesRate(
  consignments: Consignment[],
  declarationsByConsignment: Record<string, SaleDeclaration[]>,
  modelOf: (pieceId: string) => string | undefined,
): SalesRate {
  const out: SalesRate = { byShop: {}, byModel: {} };
  for (const c of consignments) {
    if (c.status === 'draft' || c.status === 'cancelled') continue;
    const sold = new Set(activeDeclarations(declarationsByConsignment[c.id] ?? []).map((d) => d.pieceId));
    for (const p of c.pieces) {
      const isSold = sold.has(p.pieceId);
      bump(out.byShop, c.shopId, isSold);
      const model = modelOf(p.pieceId);
      if (model !== undefined) bump(out.byModel, model, isSold);
    }
  }
  for (const line of [...Object.values(out.byShop), ...Object.values(out.byModel)]) {
    line.rate = line.deposited === 0 ? 0 : line.sold / line.deposited;
  }
  return out;
}

/**
 * Bilan d'un salon : chiffre d'affaires, nombre de pièces, panier moyen (par pièce), frais, marge
 * (CA − frais − coût de revient des pièces vendues), ventilation par moyen de paiement et par modèle.
 * Un coût absent de `costByPiece` compte pour 0 et la pièce est listée dans `missingCost`.
 */
export function fairSummary(input: {
  sales: FairSale[];
  fees: { amountCents: number }[];
  costByPiece: Record<string, number>;
  modelOf?: (pieceId: string) => string | undefined;
}): FairSummary {
  const revenueCents = input.sales.reduce((s, x) => s + x.priceCents, 0);
  const feesCents = input.fees.reduce((s, f) => s + f.amountCents, 0);
  const count = input.sales.length;
  let costCents = 0;
  const missingCost: string[] = [];
  const byMethod: FairSummary['byMethod'] = {};
  const byModel: FairSummary['byModel'] = {};
  for (const sale of input.sales) {
    const cost = input.costByPiece[sale.pieceId];
    if (cost === undefined) missingCost.push(sale.pieceId);
    else costCents += cost;
    const m = (byMethod[sale.method] ??= { count: 0, revenueCents: 0 });
    m.count++;
    m.revenueCents += sale.priceCents;
    const model = input.modelOf?.(sale.pieceId);
    if (model !== undefined) {
      const md = (byModel[model] ??= { count: 0, revenueCents: 0 });
      md.count++;
      md.revenueCents += sale.priceCents;
    }
  }
  return {
    revenueCents,
    count,
    averageCents: count === 0 ? 0 : Math.round(revenueCents / count),
    feesCents,
    marginCents: revenueCents - feesCents - costCents,
    byMethod,
    byModel,
    missingCost,
  };
}

/**
 * Prochain numéro « {prefix}-{année}-NNN » (3 chiffres minimum), continu par préfixe et par année.
 * Les numéros d'autres préfixes / années ou mal formés sont ignorés. Ex. nextNumber('D', ['D-2026-007'], 2026) → 'D-2026-008'.
 */
export function nextNumber(prefix: string, existing: string[], year: number): string {
  const head = `${prefix}-${year}-`;
  let max = 0;
  for (const n of existing) {
    if (!n.startsWith(head)) continue;
    const tail = n.slice(head.length);
    if (/^\d+$/.test(tail)) max = Math.max(max, Number(tail));
  }
  return `${head}${String(max + 1).padStart(3, '0')}`;
}
