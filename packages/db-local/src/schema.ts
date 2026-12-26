/**
 * Schéma local OrfèSync — cf. docs/3_DB_SCHEMA.md
 * Unités : centimes (entiers), milligrammes (entiers), titres en ‰ (entiers).
 * Les tables `IMMUTABLE` (journal des mouvements, livre de police) ne sont jamais modifiées :
 * une correction = un contre-mouvement / une contre-écriture. La synchro les fusionne par union.
 */
import type { Fineness, Metal, Mg, PricingSettings } from '@orfesync/metals';
import type { Location, Movement, PaymentMethod } from '@orfesync/stock';
import type { RegistryEntry } from '@orfesync/registry';
import type { ConsignmentStatus, ConsignmentTerms, FeeSplit, SaleDeclaration, StandStatement } from '@orfesync/consignment';

export type Id = string;
export type IsoDate = string; // 2026-12-09
export type IsoDateTime = string; // ISO UTC
export type Cents = number;

export interface BaseRecord {
  id: Id;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  hlc: string;
  deviceId: string;
  deletedAt?: IsoDateTime;
}

export interface Address {
  line1?: string;
  line2?: string;
  postalCode?: string;
  city?: string;
}

// ---------------------------------------------------------------- Atelier
/** Modules facultatifs du menu (Réglages › Mes modules). */
export type AppModule = 'fontes' | 'commandes' | 'confies' | 'salons' | 'registres' | 'compta' | 'vitrine' | 'boutique';

export interface Workshop extends BaseRecord {
  raisonSociale: string;
  nomCommercial?: string;
  /** Slug de la vitrine publique (/a/{slug}). */
  slug?: string;
  /** Réglages de la vitrine (contenu choisi, publié à la demande). */
  showcase?: { modelIds: Id[]; showPrices: boolean; customRequests: boolean; tagline?: string; about?: string; instagram?: string; website?: string; publishedAt?: string; url?: string; /** Empreinte de chaque modèle tel que publié (par id) : détecte les vrais changements depuis la publication. */ modelPrints?: Record<Id, string> };
  siret?: string;
  statut: 'micro' | 'ei' | 'societe';
  vatRegime: 'franchise' | 'assujetti';
  tvaIntra?: string;
  address: Address;
  email?: string;
  phone?: string;
  /** Module métaux précieux (livre de police, garantie, fonte). */
  preciousMetals: boolean;
  hallmark?: { symbol?: string; letters?: string; imageBlobId?: Id };
  assayOffice?: string;
  declarationExistence?: { number?: string; date?: IsoDate };
  pricing: PricingSettings;
  /** Taux de rachat proposé aux particuliers (% du cours). */
  buyBackRatePct: number;
  /** Seuil d'alerte de perte au feu (%). */
  maxMeltLossPct: number;
  hiddenModules: AppModule[];
  /** Fréquence de déclaration URSSAF. */
  urssafFrequency: 'monthly' | 'quarterly';
  liberatoire: boolean;
  /** ACRE (réduction de cotisations) et date de début d'activité : estimation URSSAF, à vérifier (phase 6). */
  acre?: boolean;
  activityStart?: IsoDate;
  accountant: 'self' | 'accountant';
  /** Mentions libres en pied de facture, IBAN. */
  invoicing: { footer?: string; iban?: string; bic?: string; paymentTermsDays: number; latePenaltyRatePct?: number };
  /** Cours saisis à la main (repli quand aucun fournisseur n'est branché), centimes / g de fin. */
  manualPrices?: Partial<Record<'au' | 'ag' | 'pt' | 'pd', { pricePerGramCents: Cents; date: IsoDate }>>;
  /** Identité visuelle des documents (docs/9_PROPAGATION.md §3) : logo (blob local, PNG/JPEG), couleur d'accent (#rrggbb). */
  /** E-mail à chaque vente indiquée par une boutique sur la page de gestion d'un dépôt (docs/15_CATALOGUE_DEPOT.md §5.1). Défaut : oui. */
  notifyPortalSales?: boolean;
  /** Atelier d'exemple : version du remplissage (mode démonstration), pour le refaire quand il évolue. */
  demoVersion?: number;
  branding?: { logoBlobId?: Id; accent?: string; /** Ancien réglage, ignoré : la mention OrfèSync est toujours affichée. */ poweredBy?: boolean };
  /** Copie lisible des photos de modèles et de pièces dans le stockage en ligne choisi (dossier « Photos », un sous-dossier par modèle). */
  photoFolder?: boolean;
  /** Banque du compte pro (identifiant de guide d'export du relevé, docs/12_RELEVE_BANCAIRE.md). */
  bank?: string;
  /** Prénom de la personne qui tient l'atelier (accueil « Bonjour, Jeanne »). */
  ownerFirstName?: string;
  /** Boutique en ligne de l'atelier (lecture du catalogue public, exports). */
  /** Boutique en ligne (docs/11_ESHOP.md) : module activé, plateforme, dates des derniers échanges de fichiers. */
  eshop?: EshopSettings;
  onboardedAt?: IsoDateTime;
}

/** Série de numérotation propre à cet appareil (docs/2_ARCHITECTURE.md §5.2) : lettre attribuée à la 1re ouverture. */
export interface DeviceSeries extends BaseRecord {
  letter: string;
  label: string;
}

// ---------------------------------------------------------------- Matières, journal, contreparties
export interface Material extends BaseRecord {
  kind: 'metal' | 'supply' | 'packaging';
  name: string;
  metal?: Metal;
  fineness?: Fineness;
  form?: 'scrap' | 'ingot' | 'wire' | 'sheet' | 'tube' | 'chain' | 'grain' | 'other';
  dimensions?: string;
  /** mg pour les métaux, pièce ou cm pour les fournitures. */
  unit: 'mg' | 'piece' | 'cm';
  alertThreshold?: number;
  /** Coût par défaut : centimes par gramme (métal) ou par unité. */
  defaultUnitCostCents?: Cents;
  archived?: boolean;
}

export type LocationRecord = Location & BaseRecord;
export type MovementRecord = Movement & BaseRecord;

export interface Counterparty extends BaseRecord {
  kind: 'individual' | 'supplier' | 'client' | 'shop' | 'assay_office';
  name: string;
  firstName?: string;
  address?: Address;
  idDocument?: { type: 'cni' | 'passport' | 'titre_sejour' | 'permis' | 'other'; number: string; issuedBy?: string; issuedAt?: IsoDate };
  idPhotoBlobId?: Id;
  email?: string;
  phone?: string;
  /** Client lié (B2C/B2B) quand la contrepartie est aussi cliente. */
  clientId?: Id;
}

/** Achat (fournisseur, particulier, matière cliente) : document regroupant ses mouvements. */
export interface Purchase extends BaseRecord {
  kind: 'supplier' | 'individual' | 'client_material';
  number: string;
  at: IsoDateTime;
  counterpartyId: Id;
  lines: { designation: string; materialId: Id; metal?: Metal; fineness?: Fineness; weightMg?: Mg; qty: number; priceCents: Cents; hallmarks?: string }[];
  totalCents: Cents;
  payment?: { method: PaymentMethod; ref?: string };
  signatureBlobId?: Id;
  photoBlobIds?: Id[];
  orderId?: Id;
  movementIds: Id[];
  note?: string;
  /** Référence de la facture du fournisseur (achat fournisseur). */
  supplierRef?: string;
  /** Achat annulé : ses mouvements ont reçu un contre-mouvement (et une contre-écriture au livre). */
  cancelledAt?: IsoDateTime;
  cancelReason?: string;
}

export interface MeltBatch extends BaseRecord {
  number: string;
  at: IsoDateTime;
  inputs: { materialId?: Id; pieceId?: Id; metal: Metal; fineness: Fineness; weightMg: Mg }[];
  output?: { materialId: Id; metal: Metal; fineness: Fineness; weightMg: Mg };
  status: 'draft' | 'done';
  movementIds: Id[];
  note?: string;
}

// ---------------------------------------------------------------- Catalogue et fabrication
export interface BomLine {
  materialId: Id;
  /** mg pour un métal, nombre d'unités sinon. */
  qty: number;
}

/** Catégories fournies par défaut. Une catégorie ajoutée par l'atelier a pour valeur l'id de sa ligne `catalogGroups`. */
export type BuiltinCategory = 'collier' | 'bracelet' | 'bague' | 'boucles' | 'cheville' | 'pendentif' | 'broche' | 'porte_cles' | 'autre';
export type ModelCategory = BuiltinCategory | (string & {});

/**
 * Réglages d'une catégorie ou d'une collection (docs/3_DB_SCHEMA.md §2.5, écran « Catégories & collections »).
 * Catégorie fournie : ligne `cat-{clé}`, créée seulement si l'atelier la modifie. Collection : reliée aux modèles par
 * son nom (`Model.collection`) ; sans ligne, elle existe quand même dès qu'un modèle la porte.
 */
export interface CatalogGroup extends BaseRecord {
  kind: 'category' | 'collection';
  /** Catégorie fournie que cette ligne règle. */
  builtin?: BuiltinCategory;
  name: string;
  /** Catégorie : nom au pluriel (menu du site). */
  plural?: string;
  /** Fin d'adresse sur le site, gardée quand on renomme. */
  slug?: string;
  description?: string;
  photoBlobId?: Id;
  /** Désactivée : plus proposée dans les fiches ni montrée sur le site ; ses modèles restent en vente. */
  hidden?: boolean;
  /** Collection passée : page Archives du site, ses pièces ne s'achètent plus en ligne. */
  past?: boolean;
  /** Catégorie fournie retirée par l'atelier. */
  removed?: boolean;
  sort?: number;
}

export interface Model extends BaseRecord {
  name: string;
  collection?: string;
  category: ModelCategory;
  description?: string;
  photoBlobIds: Id[];
  published: boolean;
  bom: BomLine[];
  laborMinutes: number;
  archived?: boolean;
  /** Préfixe des références de pièces (« TRL » → TRL-26A-0001). Déduit du nom s'il est absent. */
  refPrefix?: string;
  /** Vendu sur la boutique en ligne : inclus dans le fichier produits. */
  online?: boolean;
}

export interface Variant extends BaseRecord {
  modelId: Id;
  label: string;
  size?: string;
  metal?: Metal;
  fineness?: Fineness;
  finish?: string;
  refWeightMg?: Mg;
  bom?: BomLine[];
  laborMinutes?: number;
  pricePublicCents: Cents;
  priceProCents: Cents;
  priceMode: 'manual' | 'computed';
  sku?: string;
  archived?: boolean;
  /** Fiche correspondante sur la boutique en ligne (docs/11_ESHOP.md) : identifiants repris à l'import, renvoyés à l'export. */
  eshop?: EshopLink;
}

export type EshopPlatform = 'squarespace' | 'shopify' | 'etsy' | 'woocommerce';
export interface EshopSettings {
  enabled?: boolean;
  platform?: EshopPlatform;
  url?: string;
  ordersImportedAt?: IsoDateTime;
  productsExportedAt?: IsoDateTime;
  /** Prix et stock envoyés lors du dernier fichier produits, par déclinaison (« à mettre à jour »). */
  sent?: Record<Id, { stock: number; priceCents: number }>;
}
export interface EshopLink {
  platform: EshopPlatform;
  productId?: string;
  variantId?: string;
  /** Shopify : « URL handle » ; Squarespace : fin de l'adresse du produit. WooCommerce : productId = produit parent, variantId = variation (ou produit simple). */
  handle?: string;
}

export interface ProductionBatch extends BaseRecord {
  number: string;
  at: IsoDateTime;
  lines: { variantId: Id; qty: number }[];
  materialsUsed: { materialId: Id; qty: number; costPerUnitCents: Cents }[];
  laborMinutes: number;
  extraCostsCents: Cents;
  status: 'draft' | 'done';
  costPerUnitCents?: Cents;
  /** Modèle fabriqué (un lot = un modèle, plusieurs déclinaisons). */
  modelId?: Id;
  /** Série non suivie à l'unité (fantaisie) : une pièce par déclinaison avec `seriesQty`. */
  series?: boolean;
  /** Lot annulé par contre-mouvements. */
  cancelledAt?: IsoDateTime;
  pieceIds: Id[];
  movementIds: Id[];
  note?: string;
}

export interface Piece extends BaseRecord {
  /** Référence lisible unique : « LIC-26-0137 ». Le QR encode `ofs:p:{ref}`. */
  ref: string;
  variantId?: Id;
  modelId?: Id;
  label: string;
  batchId?: Id;
  realWeightMg?: Mg;
  metal?: Metal;
  fineness?: Fineness;
  pricePublicCents: Cents;
  priceProCents: Cents;
  costCents?: Cents;
  hallmarked: boolean;
  photoBlobIds: Id[];
  /** Matière recyclée (issue d'une fonte de vieux bijoux) : pour le certificat. */
  recycled?: boolean;
  /** Série non suivie à l'unité (fantaisie) : quantité initiale. */
  seriesQty?: number;
  /** Client pour qui la pièce est réservée (facultatif). */
  reservedFor?: Id;
  /** Réservation en cours (posée à la réservation, retirée à la levée). */
  reservedAt?: IsoDateTime;
  reservedNote?: string;
  /** Dernière impression d'étiquette confirmée (« Les étiquettes sont-elles bien sorties ? » → oui). Absent : jamais imprimée. */
  labelPrintedAt?: IsoDateTime;
  /** Prix public imprimé sur cette étiquette (absent si imprimée sans prix) : signale « prix changé depuis l'étiquette ». */
  labelPriceCents?: Cents;
}

// ---------------------------------------------------------------- Ventes
export interface Client extends BaseRecord {
  kind: 'b2c' | 'b2b';
  name: string;
  firstName?: string;
  email?: string;
  phone?: string;
  address?: Address;
  ringSizes?: string[];
  birthday?: IsoDate;
  notes?: string;
  consentMarketing?: boolean;
  siret?: string;
  tvaIntra?: string;
  /** Conditions de dépôt par défaut (dépositaire). */
  consignment?: { terms: ConsignmentTerms; defaultDays: number; statementEvery?: 'monthly' | 'on_demand'; conditions?: string; publicPriceImposed?: boolean };
}

export interface Order extends BaseRecord {
  number: string;
  clientId: Id;
  type: 'creation' | 'custom' | 'transformation' | 'repair';
  title: string;
  steps: { label: string; done: boolean; at?: IsoDateTime }[];
  quoteId?: Id;
  invoiceIds: Id[];
  clientMaterialPurchaseId?: Id;
  photoBlobIds: Id[];
  dueDate?: IsoDate;
  status: 'open' | 'ready' | 'delivered' | 'cancelled';
  notes?: string;
  trackingSentAt?: IsoDateTime;
}

export interface InvoiceRecord extends BaseRecord {
  kind: 'quote' | 'invoice' | 'credit_note' | 'deposit';
  series: string;
  number?: string;
  issuedAt?: IsoDate;
  dueAt?: IsoDate;
  clientId?: Id;
  /** Copie figée du client à l'émission. */
  clientSnapshot?: { name: string; address?: Address; siret?: string; tvaIntra?: string; email?: string; b2b: boolean };
  /** Copie figée de l'atelier émetteur à l'émission (le PDF d'un document émis ne bouge plus). */
  sellerSnapshot?: { name: string; address?: string; siret?: string; tvaIntra?: string; email?: string; phone?: string; iban?: string; bic?: string; footer?: string };
  /** Devis d'origine (facture ou acompte issus d'un devis). */
  quoteId?: Id;
  lines: { label: string; nature: 'sale' | 'service'; qty: number; unitPriceCents: Cents; vatRatePct?: number; pieceId?: Id; weightMg?: Mg; fineness?: Fineness }[];
  payments: { at: IsoDate; amountCents: Cents; method: PaymentMethod }[];
  status: 'draft' | 'issued' | 'paid' | 'cancelled';
  creditFor?: Id;
  depositIds?: Id[];
  orderId?: Id;
  consignmentId?: Id;
  mentions?: string[];
  pdfBlobId?: Id;
  sentAt?: IsoDateTime;
  remindersSent?: IsoDateTime[];
  einvoiceStatus?: 'pending' | 'sent' | 'error';
  note?: string;
}

export interface ConsignmentRecord extends BaseRecord {
  number: string;
  shopId: Id;
  locationId: Id;
  startDate: IsoDate;
  dueDate: IsoDate;
  terms: ConsignmentTerms;
  status: ConsignmentStatus;
  pieces: { pieceId: Id; ref: string; pricePublicCents: Cents; priceProCents: Cents; addedAt: IsoDateTime; addendum: number }[];
  declarations: SaleDeclaration[];
  returnedIds: Id[];
  missingIds: Id[];
  signature?: { blobId?: Id; signedAt: IsoDateTime; by: string };
  portalPublished?: boolean;
  settlementInvoiceId?: Id;
  conditions?: string;
  /** Lien du portail boutique (publication active) ; vidé au retrait. */
  portalUrl?: string;
  /** Événements du portail déjà appliqués (idempotence de la récupération). */
  portalEventIds?: Id[];
  /** Dernière consultation du portail par la boutique. */
  portalViewedAt?: IsoDateTime;
  /** Catalogue public du dépôt (docs/15_CATALOGUE_DEPOT.md) : lien actif, dernière consultation. */
  catalogUrl?: string;
  catalogViewedAt?: IsoDateTime;
  /** Dernier envoi du catalogue à la boutique (anti-doublon). */
  catalogSentAt?: IsoDateTime;
  catalogSentTo?: string;
  /** Poids indicatif affiché sur le catalogue (défaut : masqué). */
  catalogShowWeight?: boolean;
  /** Retour : références scannées absentes du dépôt, date de validation. */
  unexpectedRefs?: string[];
  returnedAt?: IsoDateTime;
}

export interface Fair extends BaseRecord {
  /** Numéro SAL-… (nextDocNumber). */
  number?: string;
  name: string;
  place?: string;
  startDate: IsoDate;
  endDate: IsoDate;
  /** Frais du salon ; stand partagé : `mine` = non partagé, `paidBy` = avancé par une partenaire (docs/14_STAND_PARTAGE.md §5). */
  fees: { label: string; amountCents: Cents; mine?: boolean; paidBy?: Id }[];
  locationId: Id;
  status: 'planned' | 'packed' | 'running' | 'closed';
  returnedIds?: Id[];
  missingIds?: Id[];
  notes?: string;
  /** Stand partagé (docs/14_STAND_PARTAGE.md) : partenaires dont l'atelier encaisse les ventes. Vide = stand seul. */
  partners?: FairPartner[];
  /** Répartition des frais partagés : parts égales (défaut), au prorata des ventes, parts fixes. */
  feeSplit?: FeeSplit;
  /** Relevés de fin de salon envoyés ou réglés (figés ; un rectificatif ajoute une version). */
  statements?: StandStatementRecord[];
}

/** Partenaire d'un stand partagé. L'id est gardé d'un salon à l'autre (« Mêmes partenaires que… »). */
export interface FairPartner {
  id: Id;
  name: string;
  email?: string;
  siret?: string;
  /** Part fixe des frais (mode `fixed`), en points de base (2500 = 25 %). */
  shareBp?: number;
  /** Commission de l'atelier sur ses ventes, en points de base. */
  commissionBp?: number;
  /** Frais de terminal répercutés sur ses ventes par carte, en points de base (175 = 1,75 %). */
  cardFeeBp?: number;
  /** Pièces apportées (liste facultative) : pas dans le stock de l'atelier. */
  items: PartnerItem[];
  /** Espèces déjà remises à la partenaire sur place. */
  cashHandedCents?: Cents;
  /** Fiche client de la partenaire (pour lui facturer la commission). */
  clientId?: Id;
  /** Facture de la commission de ce salon (brouillon ou émise). */
  commissionInvoiceId?: Id;
}

export interface PartnerItem {
  id: Id;
  label: string;
  priceCents: Cents;
  qty: number;
  ref?: string;
}

/** Relevé de fin de salon tel qu'envoyé (figé). */
export interface StandStatementRecord {
  partnerId: Id;
  version: number;
  at: IsoDateTime;
  statement: StandStatement;
  sentAt?: IsoDateTime;
  sentTo?: string;
  settledAt?: IsoDate;
  settledMethod?: PaymentMethod;
}

export interface PosSale extends BaseRecord {
  fairId?: Id;
  number: string;
  at: IsoDateTime;
  /** Pièces de l'atelier (seules comptées en recettes). Peut être vide si le ticket ne porte que des ventes de partenaires. */
  lines: { pieceId: Id; label: string; priceCents: Cents }[];
  /** Remise et total des seules lignes de l'atelier (la remise du ticket est répartie au prorata sur toutes les lignes). */
  discountCents: Cents;
  totalCents: Cents;
  /** Stand partagé : ventes encaissées pour le compte de partenaires (hors recettes, hors stock). `netCents` = après remise. */
  partnerLines?: { partnerId: Id; itemId?: Id; label: string; priceCents: Cents; netCents: Cents }[];
  /** Somme des `netCents` des lignes partenaires ; encaissé = totalCents + partnerTotalCents. */
  partnerTotalCents?: Cents;
  method: PaymentMethod;
  receiptEmail?: string;
  invoiceId?: Id;
  movementIds: Id[];
  /** Vente en ligne importée (commande de la boutique en ligne) : canal, n° de commande, acheteur. */
  channel?: 'pos' | 'eshop';
  externalRef?: string;
  buyerName?: string;
  /** Fiche client de l'acheteur (vente en ligne : créée ou retrouvée à l'import, docs/11_ESHOP.md §4). */
  clientId?: Id;
  /** Clés des lignes de commande importées (doublons d'un réimport). */
  externalKeys?: string[];
  /**
   * Ticket annulé (erreur de saisie, pièce rendue sur le stand) : le ticket reste (numéro conservé), barré.
   * Contre-mouvements de stock et contre-écritures au livre dans `cancelMovementIds` ; l'encaissement sort
   * des recettes par une ligne négative datée de l'annulation (`financePosSales`).
   */
  cancelledAt?: IsoDateTime;
  cancelReason?: string;
  cancelMovementIds?: Id[];
}

// ---------------------------------------------------------------- Registres, compta
export type RegistryRecord = RegistryEntry & BaseRecord;

export interface AssayShipment extends BaseRecord {
  number: string;
  sentAt: IsoDate;
  receivedAt?: IsoDate;
  pieceIds: Id[];
  feesCents?: Cents;
  status: 'sent' | 'received';
}

export interface Certificate extends BaseRecord {
  number: string;
  pieceId: Id;
  issuedAt: IsoDate;
  content: { label: string; metal?: Metal; fineness?: Fineness; weightMg?: Mg; hallmarks?: string; recycled: boolean; ref: string; photoBlobId?: Id; maker?: string; showcaseUrl?: string };
}

export interface Expense extends BaseRecord {
  date: IsoDate;
  supplier: string;
  label: string;
  category: 'matiere' | 'fournitures' | 'outillage' | 'salons' | 'garantie' | 'emballage' | 'transport' | 'logiciel' | 'banque' | 'autre';
  amountCents: Cents;
  method: PaymentMethod;
  receiptBlobId?: Id;
  purchaseId?: Id;
  fairId?: Id;
}

export interface BankLine extends BaseRecord {
  date: IsoDate;
  label: string;
  amountCents: Cents;
  fingerprint: string;
  status: 'new' | 'matched' | 'ignored';
  invoiceId?: Id;
  expenseId?: Id;
  purchaseId?: Id;
  /** Ce que représente l'opération une fois traitée (docs/12_RELEVE_BANCAIRE.md). */
  matchKind?: 'invoice' | 'expense' | 'purchase' | 'eshop_payout' | 'card_payout' | 'stand_payout' | 'stand_refund' | 'urssaf' | 'personal' | 'other';
  /** Stand partagé : relevé réglé par cette opération (`fairId:partnerId`). */
  standRef?: string;
  /** Paiement enregistré sur la facture par ce rapprochement (pour pouvoir le défaire). */
  paymentAt?: IsoDate;
  note?: string;
}

/** Fichiers (photos, signatures, pièces d'identité, PDF) en base64, redimensionnés sur l'appareil. */
export interface Blob extends BaseRecord {
  mime: string;
  name?: string;
  size: number;
  data: string;
  thumb?: string;
}

/** Envois en attente (e-mails, publications) quand l'appareil est hors ligne. */
export interface Outbox extends BaseRecord {
  kind: 'email' | 'publish' | 'unpublish';
  payload: unknown;
  status: 'pending' | 'sent' | 'error';
  error?: string;
  attempts: number;
}

export interface ImportBatch extends BaseRecord {
  source: string;
  startedAt: IsoDateTime;
  created: { table: TableName; id: Id; hlc: string }[];
  undoneAt?: IsoDateTime;
  /** Liste importée (`@orfesync/import`), fiches existantes complétées (non annulables). */
  entity?: string;
  updated?: number;
}

export interface EntityMap {
  workshop: Workshop;
  deviceSeries: DeviceSeries;
  locations: LocationRecord;
  materials: Material;
  counterparties: Counterparty;
  movements: MovementRecord;
  purchases: Purchase;
  meltBatches: MeltBatch;
  models: Model;
  catalogGroups: CatalogGroup;
  variants: Variant;
  productionBatches: ProductionBatch;
  pieces: Piece;
  clients: Client;
  orders: Order;
  invoices: InvoiceRecord;
  consignments: ConsignmentRecord;
  fairs: Fair;
  posSales: PosSale;
  registry: RegistryRecord;
  assayShipments: AssayShipment;
  certificates: Certificate;
  expenses: Expense;
  bankLines: BankLine;
  blobs: Blob;
  outbox: Outbox;
  importBatches: ImportBatch;
}
export type TableName = keyof EntityMap;

/** Index Dexie par table (en plus de `id` et `hlc`). */
export const TABLES: { [K in TableName]: { indexes: string } } = {
  workshop: { indexes: '' },
  deviceSeries: { indexes: 'letter' },
  locations: { indexes: 'kind, refId' },
  materials: { indexes: 'kind' },
  counterparties: { indexes: 'kind' },
  movements: { indexes: 'at, materialId, pieceId, docId' },
  purchases: { indexes: 'at, kind' },
  meltBatches: { indexes: 'at, status' },
  models: { indexes: 'collection' },
  catalogGroups: { indexes: 'kind' },
  variants: { indexes: 'modelId' },
  productionBatches: { indexes: 'at, status' },
  pieces: { indexes: 'ref, variantId, modelId' },
  clients: { indexes: 'kind' },
  orders: { indexes: 'clientId, status' },
  invoices: { indexes: 'clientId, status, issuedAt, kind' },
  consignments: { indexes: 'shopId, status' },
  fairs: { indexes: 'startDate, status' },
  posSales: { indexes: 'fairId, at' },
  registry: { indexes: 'at, series, movementId' },
  assayShipments: { indexes: 'status' },
  certificates: { indexes: 'pieceId' },
  expenses: { indexes: 'date, category' },
  bankLines: { indexes: 'date, status, fingerprint' },
  blobs: { indexes: '' },
  outbox: { indexes: 'status' },
  importBatches: { indexes: 'startedAt' },
};

export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Tables en ajout seul : jamais modifiées, fusionnées par union (docs/2_ARCHITECTURE.md §5.2). */
export const IMMUTABLE: ReadonlySet<TableName> = new Set<TableName>(['movements', 'registry']);
/** Tables qui ne voyagent pas dans les sauvegardes (propres à l'appareil). */
export const DEVICE_ONLY: ReadonlySet<TableName> = new Set<TableName>(['outbox']);
/** Tables de fichiers : contenu vidé à la suppression (la tombstone ne transporte pas la photo). */
export const FILE_TABLES: ReadonlySet<TableName> = new Set<TableName>(['blobs']);

export const WORKSHOP_ID = 'workshop';
export const SCHEMA_VERSION = 1;
