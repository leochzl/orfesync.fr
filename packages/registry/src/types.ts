import type { Cents, Fineness, Metal, Mg } from '@orfesync/metals';
import type { MovementNature, PaymentMethod } from '@orfesync/stock';

/** Contrepartie figée dans l'écriture (copie au moment de l'écriture, jamais une référence vivante). */
export interface CounterpartySnapshot {
  kind: 'individual' | 'supplier' | 'client' | 'shop' | 'assay_office' | 'anonymous';
  name: string;
  address?: string;
  idDocument?: { type: string; number: string; issuedBy?: string; issuedAt?: string };
}

/** Données d'une écriture avant chaînage. */
export interface RegistryDraft {
  at: string; // ISO date-heure
  direction: 'in' | 'out';
  nature: MovementNature;
  movementId: string;
  designation: string;
  metal: Metal;
  fineness: Fineness;
  weightMg: Mg;
  hallmarks?: string;
  counterparty: CounterpartySnapshot;
  priceCents?: Cents;
  payment?: PaymentMethod;
  docRef?: string;
  /** Contre-écriture : id de l'écriture annulée. */
  reverses?: string;
}

/** Écriture chaînée, immuable. `series` = lettre de l'appareil (A, B…), `seq` continu dans la série. */
export interface RegistryEntry extends RegistryDraft {
  id: string;
  series: string;
  seq: number;
  prevHash: string;
  hash: string;
}

/** Paramètres datés (docs/6_REGISTRES_LEGAUX.md §7) — à faire valider par le bureau de garantie. */
export interface RegistryParams {
  effectiveFrom: string;
  retentionYears: number;
  /** Montant au-delà duquel un achat à un particulier ne peut pas être payé en espèces (centimes) ; null = non défini. */
  individualCashLimitCents: Cents | null;
  consignmentInRegistry: boolean;
  minWeightMg: Mg;
  metalsInScope: Metal[];
}

// ——— Ajouts (implémentation du package) ———

/** Sens d'une écriture au livre de police. */
export type RegistryDirection = 'in' | 'out';

/**
 * Contexte d'un `transfer` : seul un dépôt-vente peut entrer au livre, et seulement si
 * `params.consignmentInRegistry` est vrai. Le mouvement seul ne dit pas si un emplacement est une boutique :
 * l'appelant le précise (`toShop` = remise à une boutique → sortie ; `fromShop` = retour de boutique → entrée).
 */
export interface TransferContext {
  toShop?: boolean;
  fromShop?: boolean;
}

/** Données fournies par l'appelant pour transformer un mouvement en brouillon d'écriture. */
export interface DraftContext {
  designation: string;
  counterparty: CounterpartySnapshot;
  hallmarks?: string;
  docRef?: string;
  transfer?: TransferContext;
  /** Si le mouvement est un contre-mouvement (`movement.reverses`) : id de l'ÉCRITURE annulée. */
  reversesEntryId?: string;
}

/** Résultat de `verifyChain`. */
export type ChainCheck =
  | { ok: true }
  | { ok: false; series: string; seq: number; reason: 'hash' | 'link' | 'sequence' };

export interface DirectionTotals {
  /** Nombre d'écritures nettes (une écriture annulée et sa contre-écriture s'annulent). */
  count: number;
  weightMg: Mg;
  fineWeightMg: Mg;
}

/** Totaux d'un métal : entrées, sorties, solde (entrées − sorties). */
export interface MetalTotals {
  in: DirectionTotals;
  out: DirectionTotals;
  net: { weightMg: Mg; fineWeightMg: Mg };
}

export interface RegistryWarning {
  code: 'cash_over_limit' | 'cash_limit_unknown';
  message: string;
  /** Vrai = l'app doit refuser l'enregistrement tel quel. */
  blocking: boolean;
}
