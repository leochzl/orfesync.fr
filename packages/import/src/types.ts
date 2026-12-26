import type { Id } from '@orfesync/db-local';

/**
 * Listes importables / exportables. `catalog` = une ligne par déclinaison (les lignes d'un même modèle
 * forment le modèle) ; `suppliers` = contreparties de type fournisseur.
 */
export type ImportTable = 'clients' | 'catalog' | 'materials' | 'pieces' | 'expenses' | 'suppliers' | 'eshopOrders' | 'orders' | 'invoices';

/** Boutique en ligne reconnue d'après les en-têtes (docs/11_ESHOP.md). */
export type EshopPlatform = 'squarespace' | 'shopify' | 'etsy' | 'woocommerce';

export type FieldType =
  | 'text' | 'longtext' | 'date' | 'int' | 'number' | 'money' | 'bool' | 'enum' | 'list' | 'phone' | 'email'
  /** Grammes → milligrammes. */
  | 'weight'
  /** Titre en ‰ (accepte carats, pourcentage, 0,925). */
  | 'fineness';

export interface EnumOption {
  value: string;
  label: string;
  synonyms?: string[];
}

export interface FieldSpec {
  /** Chemin dans l'enregistrement (`address.city`) ; préfixe `_` = champ virtuel traité par `finalize` / `exportValue`. */
  key: string;
  label: string;
  type: FieldType;
  /** En-têtes de colonnes reconnus automatiquement (comparaison sans accents ni casse). */
  synonyms?: string[];
  options?: EnumOption[];
  required?: boolean;
  /** Aide affichée sous le champ dans l'assistant. */
  hint?: string;
  /** Champ d'import seulement (absent de l'export). */
  importOnly?: boolean;
  /** Champ d'export seulement (calculé : stock, statut…). */
  exportOnly?: boolean;
  /** Valeur d'exemple pour le modèle de fichier à télécharger (atelier fictif). */
  example?: string | number;
}

export type Values = Record<string, unknown>;
export type AnyRecord = Record<string, unknown> & { id: Id };

/** Références résolues par nom (modèle d'une pièce…). */
export type RefKind = 'model';

export interface BuildContext {
  today: string;
  newId(): Id;
  resolve(kind: RefKind, name: string): Id | undefined;
  /** Prix pro par défaut = prix public × ce ratio (réglages de l'atelier). */
  proRatio: number;
  /** Fichier exporté d'une boutique en ligne (identifiants à conserver). */
  platform?: EshopPlatform;
  /** Catégories de modèles de l'atelier (ajoutées ou renommées), reconnues avant celles fournies. */
  categories?: EnumOption[];
}

export interface ExportContext {
  /** Nom d'une catégorie de modèle dans l'atelier (ajoutée ou renommée). */
  categoryLabel?(category: string): string | undefined;
  get(table: string, id?: Id): Record<string, unknown> | undefined;
  /** Valeurs calculées par l'app (stock d'une matière, statut d'une pièce, solde d'une facture…). */
  computed(entity: ImportTable, rec: AnyRecord, key: string): unknown;
}

export interface Built {
  errors?: string[];
  warnings?: string[];
  /** Données d'écriture qui ne vont pas dans l'enregistrement (stock de départ, modèle à créer…). */
  meta?: Record<string, unknown>;
}

export interface EntitySpec {
  table: ImportTable;
  label: string;
  plural: string;
  /** Phrase courte : ce que l'import crée. */
  description: string;
  /** Export seulement (factures, commandes : documents numérotés, jamais importés). */
  exportOnly?: boolean;
  /** Mots qui, dans le nom d'une feuille, désignent cette entité. */
  detect: string[];
  fields: FieldSpec[];
  /**
   * Lignes rattachées à la précédente (variantes d'un produit Squarespace / Shopify, articles d'une commande) :
   * quand le champ `by` est vide ou identique à celui de la ligne précédente, les champs `keys` vides en sont repris.
   */
  inherit?: { by: string; keys: string[] };
  defaults(ctx: BuildContext, v: Values): Record<string, unknown>;
  finalize?(rec: Record<string, unknown>, v: Values, ctx: BuildContext): Built | void;
  /** Clé de doublon (enregistrements existants et lignes importées). */
  dedupeKey?(rec: Record<string, unknown>, meta?: Record<string, unknown>): string | undefined;
  /** Clés secondaires comparées aux fiches existantes seulement (identifiant de boutique, référence). */
  altKeys?(rec: Record<string, unknown>, meta?: Record<string, unknown>): string[];
  /** Lignes identiques légitimes (même article deux fois dans une commande) : numérotées au lieu d'être des doublons. */
  repeatable?: boolean;
  /** Valeur exportée d'un champ virtuel (`_…`). */
  exportValue?(rec: AnyRecord, key: string, ctx: ExportContext): unknown;
  /** Libellé court d'un enregistrement (aperçu, doublons). */
  title(rec: Record<string, unknown>, meta?: Record<string, unknown>): string;
}
