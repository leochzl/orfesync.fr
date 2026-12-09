import { isPrecious } from './labels';
import type {
  Cents,
  CostLine,
  Fineness,
  Metal,
  MetalLot,
  MetalPrice,
  Mg,
  PreciousMetal,
  PricingSettings,
} from './types';

/** Arrondi à une décimale (pourcentages affichés). */
export function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

/** Poids de métal fin (mg) : poids × titre / 1000, arrondi au mg. */
export function fineWeightMg(weightMg: Mg, fineness: Fineness): Mg {
  return Math.round((weightMg * fineness) / 1000);
}

/** Cours sous forme de liste datée (le plus récent par métal est retenu) ou de table métal → centimes/g fin. */
export type PriceSource = readonly MetalPrice[] | Readonly<Partial<Record<PreciousMetal, Cents>>>;

/** Cours retenu pour un métal : le plus récent de la liste, ou la valeur de la table. `undefined` si inconnu. */
export function priceFor(prices: PriceSource, metal: PreciousMetal): Cents | undefined {
  if (Array.isArray(prices)) {
    let best: MetalPrice | undefined;
    for (const p of prices as readonly MetalPrice[]) {
      if (p.metal === metal && (!best || p.date >= best.date)) best = p;
    }
    return best?.pricePerGramCents;
  }
  return (prices as Partial<Record<PreciousMetal, Cents>>)[metal];
}

/**
 * Valeur au cours d'un lot (centimes) : poids fin × cours du gramme fin.
 * Métal non précieux ou cours inconnu → 0.
 */
export function valueAtMarketCents(lot: MetalLot, prices: PriceSource): Cents {
  if (!isPrecious(lot.metal)) return 0;
  const price = priceFor(prices, lot.metal);
  if (price === undefined) return 0;
  return Math.round((lot.weightMg * lot.fineness * price) / 1_000_000);
}

export type MeltWarning = 'mixed_metals' | 'fineness_gain' | 'loss_high' | 'weight_gain';

export interface MeltResult {
  inputWeightMg: Mg;
  inputFineMg: Mg;
  outputFineMg: Mg;
  /** Perte au feu (poids brut). Négative si la sortie pèse plus que les entrées. */
  lossMg: Mg;
  /** Perte en % du poids d'entrée, 1 décimale. */
  lossPct: number;
  /** Perte de métal fin. */
  fineLossMg: Mg;
  /** Titre moyen pondéré des entrées (‰, entier). */
  averageInputFineness: Fineness;
  /** Avertissement principal (priorité : mixed_metals > weight_gain > fineness_gain > loss_high). */
  warning?: MeltWarning;
  /** Tous les avertissements constatés, dans l'ordre de priorité. */
  warnings: MeltWarning[];
}

export interface MeltOptions {
  /** Seuil d'alerte de perte au feu, en % (défaut 3). Alerte si la perte le dépasse strictement. */
  maxLossPct?: number;
}

/** Bilan d'un lot de fonte : poids, poids fin, perte au feu et avertissements. */
export function meltResult(
  inputs: readonly MetalLot[],
  output: MetalLot,
  opts: MeltOptions = {},
): MeltResult {
  if (inputs.length === 0) throw new Error('Une fonte demande au moins une entrée.');
  const maxLossPct = opts.maxLossPct ?? 3;
  let inputWeightMg = 0;
  let fineExact = 0; // mg × ‰
  for (const lot of inputs) {
    inputWeightMg += lot.weightMg;
    fineExact += lot.weightMg * lot.fineness;
  }
  const inputFineMg = Math.round(fineExact / 1000);
  const outputFineMg = fineWeightMg(output.weightMg, output.fineness);
  const lossMg = inputWeightMg - output.weightMg;
  const lossPct = inputWeightMg > 0 ? round1((lossMg / inputWeightMg) * 100) : 0;
  const averageExact = inputWeightMg > 0 ? fineExact / inputWeightMg : 0;

  const warnings: MeltWarning[] = [];
  const metals = new Set<Metal>([...inputs.map((l) => l.metal), output.metal]);
  if (metals.size > 1) warnings.push('mixed_metals');
  if (lossMg < 0) warnings.push('weight_gain');
  if (output.fineness > averageExact) warnings.push('fineness_gain');
  if (lossPct > maxLossPct) warnings.push('loss_high');

  const result: MeltResult = {
    inputWeightMg,
    inputFineMg,
    outputFineMg,
    lossMg,
    lossPct,
    fineLossMg: inputFineMg - outputFineMg,
    averageInputFineness: Math.round(averageExact),
    warnings,
  };
  if (warnings[0]) result.warning = warnings[0];
  return result;
}

export interface BatchCostInput {
  lines: readonly CostLine[];
  laborMinutes: number;
  hourlyRateCents: Cents;
  /** Nombre de pièces du lot (entier ≥ 1). */
  units: number;
}

export interface BatchCost {
  materialCents: Cents;
  supplyCents: Cents;
  flatCents: Cents;
  laborCents: Cents;
  totalCents: Cents;
  perUnitCents: Cents;
}

/** Coût de revient d'un lot de fabrication (chaque poste arrondi au centime, total = somme des postes). */
export function batchCost(input: BatchCostInput): BatchCost {
  const { lines, laborMinutes, hourlyRateCents, units } = input;
  if (!Number.isInteger(units) || units < 1) throw new Error('Le nombre de pièces doit être un entier ≥ 1.');
  if (!(laborMinutes >= 0)) throw new Error('Le temps passé ne peut pas être négatif.');
  let material = 0;
  let supply = 0;
  let flat = 0;
  for (const line of lines) {
    switch (line.kind) {
      case 'metal':
        material += (line.weightMg * line.costPerGramCents) / 1000;
        break;
      case 'unit':
        supply += line.qty * line.unitCostCents;
        break;
      case 'flat':
        flat += line.amountCents;
        break;
    }
  }
  const materialCents = Math.round(material);
  const supplyCents = Math.round(supply);
  const flatCents = Math.round(flat);
  const laborCents = Math.round((laborMinutes * hourlyRateCents) / 60);
  const totalCents = materialCents + supplyCents + flatCents + laborCents;
  return {
    materialCents,
    supplyCents,
    flatCents,
    laborCents,
    totalCents,
    perUnitCents: Math.round(totalCents / units),
  };
}

/** Arrondit un prix public (centimes) selon le réglage, toujours vers le haut. */
export function roundPublicPrice(cents: Cents, rounding: PricingSettings['rounding']): Cents {
  if (cents <= 0) return cents;
  switch (rounding) {
    case 'euro':
      return Math.ceil(cents / 100) * 100;
    case 'five':
      return Math.ceil(cents / 500) * 500;
    case 'nine': {
      const euros = Math.ceil(cents / 100);
      return (euros + ((((9 - euros) % 10) + 10) % 10)) * 100;
    }
    case 'none':
      return cents;
  }
}

/** Prix pro et public à partir du coût de revient (coefficients réglables, arrondi du public seulement). */
export function computePrice(
  costCents: Cents,
  settings: Pick<PricingSettings, 'coefPro' | 'coefPublic' | 'rounding'>,
): { proCents: Cents; publicCents: Cents } {
  return {
    proCents: Math.round(costCents * settings.coefPro),
    publicCents: roundPublicPrice(Math.round(costCents * settings.coefPublic), settings.rounding),
  };
}

/**
 * Prix de rachat suggéré à un particulier : poids fin × cours du gramme fin × taux de rachat (%).
 * Métal non précieux → 0.
 */
export function buyBackPriceCents(lot: MetalLot, pricePerGramCents: Cents, ratePct: number): Cents {
  if (!isPrecious(lot.metal)) return 0;
  if (!(ratePct >= 0)) throw new Error('Le taux de rachat ne peut pas être négatif.');
  return Math.round((lot.weightMg * lot.fineness * pricePerGramCents * ratePct) / 100_000_000);
}

/**
 * Alerte prix : le prix public actuel est inférieur au prix calculé de plus de `tolerancePct` %.
 * Renvoie l'écart (centimes, et % du prix calculé à 1 décimale), ou null si le prix tient.
 */
export function priceAlert(
  currentPublicCents: Cents,
  computedPublicCents: Cents,
  tolerancePct = 5,
): null | { gapCents: Cents; gapPct: number } {
  if (computedPublicCents <= 0) return null;
  const gapCents = computedPublicCents - currentPublicCents;
  if (gapCents <= 0) return null;
  const gapPct = (gapCents / computedPublicCents) * 100;
  if (gapPct <= tolerancePct) return null;
  return { gapCents, gapPct: round1(gapPct) };
}
