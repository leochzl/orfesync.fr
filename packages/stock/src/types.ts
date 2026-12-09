import type { Cents, Fineness, Metal, Mg } from '@orfesync/metals';

/** Emplacement spécial « hors stock » (vendu, perdu, perte au feu, avant achat). Toujours cet id. */
export const OUTSIDE = 'outside';
/** Atelier principal : id fixe créé à la configuration. */
export const WORKSHOP = 'workshop';

export type LocationKind = 'workshop' | 'shop' | 'fair' | 'client' | 'foundry' | 'assay_office' | 'outside';
export interface Location {
  id: string;
  kind: LocationKind;
  name: string;
  /** Dépôt, salon ou client lié. */
  refId?: string;
  active: boolean;
}

/** Natures de mouvement (docs/3_DB_SCHEMA.md §2.4). */
export type MovementNature =
  | 'purchase'
  | 'purchase_individual'
  | 'client_material_in'
  | 'client_material_out'
  | 'melt_in'
  | 'melt_out'
  | 'melt_loss'
  | 'consumption'
  | 'production'
  | 'transfer'
  | 'sale'
  | 'return'
  | 'assay_out'
  | 'assay_in'
  | 'adjustment';

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'cheque' | 'other';

/**
 * Mouvement du journal. IMMUABLE : jamais modifié, corrigé par contre-mouvement (`reverses`).
 * Un mouvement porte soit une matière (`materialId`, quantité dans l'unité de la matière : mg, pièce, cm),
 * soit une pièce (`pieceId`, qty = nombre d'exemplaires, 1 pour une pièce suivie à l'unité).
 * `qty` est toujours POSITIF : le sens est donné par from → to.
 */
export interface Movement {
  id: string;
  at: string; // ISO date-heure
  nature: MovementNature;
  materialId?: string;
  pieceId?: string;
  qty: number;
  /** Poids réel déplacé (mg) — égal à qty pour une matière en mg ; poids de la pièce sinon. */
  weightMg?: Mg;
  metal?: Metal;
  fineness?: Fineness;
  fromLocationId: string;
  toLocationId: string;
  counterpartyId?: string;
  totalPriceCents?: Cents;
  payment?: { method: PaymentMethod; ref?: string };
  /** Document à l'origine : achat, fonte, lot, facture, dépôt, salon, inventaire. */
  docType?:
    | 'purchase'
    | 'melt'
    | 'production'
    | 'invoice'
    | 'consignment'
    | 'fair'
    | 'pos'
    | 'inventory'
    | 'order'
    | 'assay';
  docId?: string;
  /** Contre-mouvement : id du mouvement annulé. */
  reverses?: string;
  /** Propriété de la cliente (matière confiée), jamais comptée dans la valeur du stock de l'atelier. */
  clientOwned?: boolean;
  note?: string;
}

/** Ligne de stock agrégée. */
export interface StockLine {
  qty: number;
  weightMg: Mg;
}

export type PieceStatus =
  'workshop' | 'consigned' | 'fair' | 'client' | 'assay' | 'sold' | 'missing' | 'unknown';
