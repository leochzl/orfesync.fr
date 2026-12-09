import type { Movement, PaymentMethod } from '@orfesync/stock';

type Cents = number;

/** Conditions d'un dépositaire (docs/7_CONFIES.md §3). */
export type ConsignmentTerms =
  | { mode: 'commission'; ratePct: number } // la boutique garde ratePct % du prix public
  | { mode: 'wholesale' }; // la boutique paie le prix pro de chaque pièce

export type ConsignmentStatus = 'draft' | 'active' | 'returning' | 'closed' | 'cancelled';

/** Pièce telle que vue par le module confiés. */
export interface ConsignedPiece {
  pieceId: string;
  ref: string;
  pricePublicCents: Cents;
  priceProCents: Cents;
}

export interface Consignment {
  id: string;
  number: string;
  shopId: string; // client B2B
  locationId: string; // emplacement « Boutique X » créé pour ce dépôt
  startDate: string; // AAAA-MM-JJ
  dueDate: string;
  terms: ConsignmentTerms;
  status: ConsignmentStatus;
  /** Pièces remises (bon + avenants), dans l'ordre. */
  pieces: (ConsignedPiece & { addedAt: string; addendum: number })[];
}

/** Déclaration de vente (portail boutique ou relevé saisi). */
export interface SaleDeclaration {
  pieceId: string;
  at: string;
  source: 'portal' | 'statement' | 'return';
  cancelledAt?: string;
}

export interface ConsignmentState {
  onDeposit: ConsignedPiece[];
  sold: ConsignedPiece[];
  returned: ConsignedPiece[];
  missing: ConsignedPiece[];
  valuePublicCents: Cents;
  valueNetCents: Cents;
  dueCents: Cents;
  daysToDue: number;
}

export interface ReturnReconciliation {
  returned: string[]; // pieceIds revenus (scannés)
  sold: string[]; // déclarés vendus ou non scannés et marqués vendus
  missing: string[]; // attendus, ni scannés ni déclarés vendus
  unexpected: string[]; // références scannées qui n'étaient pas dans ce dépôt
  /** Ajout : pièces déclarées vendues MAIS scannées au retour (déclaration erronée, à annuler). Classées dans `returned`. */
  conflicts: string[];
}

export type { Movement };

// ——— Ajouts (implémentation du package) ———

/** Pièce de dépôt telle que stockée dans `Consignment.pieces`. */
export type DepositedPiece = Consignment['pieces'][number];

/** Ligne de facture de règlement (au prix net). Poids et titre repris s'ils sont fournis (métal précieux). */
export interface SettlementLine {
  label: string;
  nature: 'sale';
  qty: 1;
  unitPriceCents: Cents;
  pieceId: string;
  weightMg?: number;
  fineness?: number;
}

/** Taux de vente : pièces vendues / pièces déposées. */
export interface SalesRateLine {
  deposited: number;
  sold: number;
  /** Entre 0 et 1 (0 si rien déposé). */
  rate: number;
}

export interface SalesRate {
  byShop: Record<string, SalesRateLine>;
  byModel: Record<string, SalesRateLine>;
}

export interface FairSale {
  pieceId: string;
  priceCents: Cents;
  method: PaymentMethod;
}

export interface FairSummary {
  revenueCents: Cents;
  count: number;
  /** Panier moyen par pièce vendue, arrondi au centime (0 sans vente). */
  averageCents: Cents;
  feesCents: Cents;
  /** Chiffre d'affaires − frais − coût de revient des pièces vendues. */
  marginCents: Cents;
  byMethod: Partial<Record<PaymentMethod, { count: number; revenueCents: Cents }>>;
  /** Ventes par modèle (si `modelOf` est fourni). */
  byModel: Record<string, { count: number; revenueCents: Cents }>;
  /** Pièces vendues sans coût de revient connu (marge surestimée). */
  missingCost: string[];
}

export type { PaymentMethod };
