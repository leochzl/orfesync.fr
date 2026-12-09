/** Montant en centimes d'euro (entier). */
export type Cents = number;
/** Date ISO « AAAA-MM-JJ » (un horodatage ISO complet est accepté : seuls les 10 premiers caractères comptent). */
export type IsoDate = string;

/** Nature d'une ligne : vente de bijou (BIC ventes) ou prestation (réparation, transformation, gravure — BIC prestations). */
export type LineNature = 'sale' | 'service';

export interface InvoiceLine {
  label: string;
  nature: LineNature;
  /** Quantité (peut être décimale, ex. 1,5 h de main-d'œuvre). */
  qty: number;
  /** Prix unitaire HT en centimes (en franchise de TVA, HT = TTC). */
  unitPriceCents: Cents;
  /** Taux de TVA en % (ex. 20, 5.5). Ignoré en franchise ; par défaut `VAT_PARAMS.defaultRatePct` si assujetti. */
  vatRatePct?: number;
  pieceId?: string;
  weightMg?: number;
  /** Titre en ‰ (ex. 750). */
  fineness?: number;
}

/** quote = devis, invoice = facture, credit_note = avoir, deposit = facture d'acompte. */
export type InvoiceKind = 'quote' | 'invoice' | 'credit_note' | 'deposit';

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'check' | 'other';

export interface Payment {
  at: IsoDate;
  /** Montant encaissé (ou remboursé pour un avoir), toujours positif. */
  amountCents: Cents;
  method: PaymentMethod;
}

export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'cancelled';

export interface Invoice {
  id: string;
  kind: InvoiceKind;
  series: string;
  /** Numéro formaté (`formatNumber`), absent tant que le document est un brouillon. */
  number?: string;
  issuedAt?: IsoDate;
  dueAt?: IsoDate;
  /** Nom du client figé à l'émission (livre des recettes). */
  clientName?: string;
  lines: InvoiceLine[];
  payments: Payment[];
  status: InvoiceStatus;
  /** Avoir : numéro de la facture corrigée. */
  creditFor?: string;
  /** Facture de solde : ids des factures d'acompte déduites. */
  depositIds?: string[];
}

export interface Workshop {
  statut: 'micro' | 'ei' | 'societe';
  vatRegime: 'franchise' | 'assujetti';
  raisonSociale: string;
  siret?: string;
  tvaIntra?: string;
  address?: string;
}

/** Vente de caisse de salon (ticket). Prix TTC. */
export interface PosSale {
  id: string;
  ref?: string;
  at: IsoDate;
  lines: { label?: string; nature?: LineNature; qty?: number; priceCents: Cents; vatRatePct?: number; pieceId?: string }[];
  method: PaymentMethod;
  clientName?: string;
  /** Si une facture a été émise pour ce ticket, l'encaissement est compté via la facture (pas de doublon). */
  invoiceId?: string;
}

export interface Purchase {
  date: IsoDate;
  supplier: string;
  label: string;
  amountCents: Cents;
  method: PaymentMethod;
  docRef?: string;
}
