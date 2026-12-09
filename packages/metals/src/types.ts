/**
 * Unités internes (docs/3_DB_SCHEMA.md §1) : centimes (entiers), milligrammes (entiers), titres en millièmes (entiers, ‰).
 */
export type Cents = number;
export type Mg = number;
/** Titre en millièmes : 750 = or 18 carats, 925 = argent sterling. */
export type Fineness = number;

export type Metal = 'au' | 'ag' | 'pt' | 'pd' | 'brass' | 'steel' | 'copper' | 'other';
/** Métaux précieux au sens de la garantie (livre de police). */
export type PreciousMetal = 'au' | 'ag' | 'pt' | 'pd';

/** Cours d'un métal : centimes d'euro par gramme de métal PUR (fin). */
export interface MetalPrice {
  metal: PreciousMetal;
  date: string; // AAAA-MM-JJ
  pricePerGramCents: Cents;
  source: string;
}

/** Une quantité de métal (entrée ou sortie de fonte, stock…). */
export interface MetalLot {
  metal: Metal;
  fineness: Fineness;
  weightMg: Mg;
}

/** Ligne de coût d'un lot de fabrication. */
export type CostLine =
  | { kind: 'metal'; weightMg: Mg; costPerGramCents: Cents } // matière pesée, coût au gramme (cours ou prix d'achat)
  | { kind: 'unit'; qty: number; unitCostCents: Cents } // fourniture à l'unité (fermoir, emballage)
  | { kind: 'flat'; amountCents: Cents }; // frais divers du lot

export interface PricingSettings {
  hourlyRateCents: Cents;
  /** Coefficient appliqué au coût de revient pour le prix pro (ex. 2). */
  coefPro: number;
  /** Coefficient appliqué au coût de revient pour le prix public (ex. 2,5 ou prixPro × 2). */
  coefPublic: number;
  /** Arrondi du prix public : 'none' | 'euro' (à l'euro) | 'five' (à 5 € près) | 'nine' (…9 €). */
  rounding: 'none' | 'euro' | 'five' | 'nine';
}
