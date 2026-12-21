/**
 * Contrat des sites OrfèSync (docs/17_SITE_BOUTIQUE.md §5) : ce que l'app publie, ce que le serveur garde,
 * ce que les thèmes affichent. Unités : centimes, milligrammes (entiers).
 */

export type SiteStatus = 'draft' | 'live' | 'paused';

export interface SiteImage {
  url: string;
  alt?: string;
  /** Dimensions d'origine si connues (ratio d'affichage). */
  w?: number;
  h?: number;
}

/** Police fournie par l'atelier (fichiers dont il détient la licence) ; sinon, celles du thème. */
export interface SiteFont {
  family: string;
  /** Fichiers WOFF2/OTF publics, par graisse. */
  files?: { url: string; weight?: number; style?: 'normal' | 'italic' }[];
}

export interface SiteLink {
  label: string;
  href: string;
}

/**
 * Texte riche minimal : paragraphes séparés par une ligne vide ; une ligne qui commence par « ## » est un intertitre,
 * par « > » une citation, par « - » un élément de liste. Pas de HTML (rien à assainir côté thème).
 */
export type RichText = string;

export interface SiteContent {
  version: 1;
  brand: {
    name: string;
    tagline?: string;
    /** Logo pour fond clair et pour fond sombre (souvent blanc). */
    logo?: SiteImage;
    logoOnDark?: SiteImage;
    /** Poinçon, monogramme : petit signe repris en pied de page. */
    mark?: SiteImage;
    favicon?: SiteImage;
    /** Couleur d'accent (#rrggbb), facultative : le thème a la sienne. */
    accent?: string;
    fonts?: { heading?: SiteFont; body?: SiteFont; ui?: SiteFont };
  };
  /** Bandeau d'annonce en haut du site (« Livraison offerte dès 80 € »). */
  announcement?: string;
  home: {
    /** `lettering` : texte manuscrit en image (PNG transparent), affiché à la place du titre ; son `alt` porte le texte. */
    hero: { title?: string; subtitle?: string; images: SiteImage[]; cta?: SiteLink; lettering?: SiteImage };
    intro?: { title?: string; text: RichText; image?: SiteImage };
    /** Mise en avant : une collection (slug) ou, à défaut, les nouveautés. */
    featured?: { title?: string; collection?: string };
    /** Bandeau d'engagements (« Réemploi », « Fait main à Marseille »…). */
    values?: { title: string; text?: string; image?: SiteImage }[];
    /** `lettering` : la phrase en écriture manuscrite (image), `image` : photo de fond. */
    quote?: { text: string; author?: string; lettering?: SiteImage; image?: SiteImage };
  };
  about: { title: string; lead?: string; text: RichText; images: SiteImage[] };
  contact: { title: string; text?: RichText; name?: string; email?: string; phone?: string; address?: string; showForm: boolean; image?: SiteImage };
  social: { instagram?: string; facebook?: string; tiktok?: string; pinterest?: string };
  /** Mention en pied de page (crédits photo, identité visuelle…). */
  footer?: {
    text?: string;
    /** Crédits : « Identité » par « Bureau La Frappe » (lien facultatif). Trois au plus. */
    credits?: { label: string; name: string; href?: string }[];
  };
  seo: { title?: string; description?: string; image?: SiteImage };
}

// ---------------------------------------------------------------- Catalogue publié
export type Edition = 'unique' | 'series' | 'made_to_order';

export interface SiteVariant {
  /** Id de la déclinaison dans l'app (ou id d'origine pour une reprise). */
  id: string;
  label: string;
  size?: string;
  priceCents: number;
  /** Quantité disponible à l'atelier au moment de la publication. */
  available: number;
  sku?: string;
}

export interface SiteProduct {
  /** Id du modèle dans l'app. */
  id: string;
  /** Adresse : /shop/p/{slug}. Reprise de la boutique précédente si connue. */
  slug: string;
  name: string;
  /** Slug de catégorie. */
  category?: string;
  /** Slug de collection. */
  collection?: string;
  description?: RichText;
  images: SiteImage[];
  /** « Argent 925 recyclé », « Or 750 »… */
  material?: string;
  /** Poids de métal indicatif. */
  weightMg?: number;
  edition?: Edition;
  editionSize?: number;
  /** Ordre d'affichage (plus petit d'abord). */
  sort?: number;
  addedAt?: string;
  variants: SiteVariant[];
}

export interface SiteCategory {
  slug: string;
  label: string;
}

export interface SiteCollection {
  slug: string;
  name: string;
  description?: RichText;
  image?: SiteImage;
  /** Collection épuisée : montrée dans /archives, sans achat. */
  archived?: boolean;
}

export interface SiteCatalog {
  version: 1;
  publishedAt: string;
  /** `app` : publié par l'app ; `import` : repris d'une ancienne boutique (aperçu, avant la 1re publication). */
  source: 'app' | 'import';
  categories: SiteCategory[];
  collections: SiteCollection[];
  products: SiteProduct[];
}

// ---------------------------------------------------------------- Réglages
export interface ShippingMethod {
  id: string;
  label: string;
  priceCents: number;
  /** « 2 à 4 jours ouvrés ». */
  delay?: string;
  /** Codes pays ISO acceptés ; absent = tous les pays de la boutique. */
  countries?: string[];
  /** Proposé seulement sous / au-delà d'un montant de panier (ex. envoi avec signature au-delà de 150 €). */
  minSubtotalCents?: number;
  maxSubtotalCents?: number;
  /** Retrait à l'atelier : pas d'adresse de livraison demandée. */
  pickup?: boolean;
}

export type LegalStatus = 'micro' | 'ei' | 'societe' | 'autre';

export interface LegalInfo {
  businessName?: string;
  tradeName?: string;
  status?: LegalStatus;
  /** SARL, SAS… (société). */
  legalForm?: string;
  capital?: string;
  siret?: string;
  /** « RCS Marseille 123 456 789 » ou « RM 13 ». */
  registry?: string;
  vatFranchise?: boolean;
  vatNumber?: string;
  address?: string;
  email?: string;
  phone?: string;
  /** Directeur·rice de la publication. */
  director?: string;
  mediator?: { name: string; url?: string };
  /** Délai de rétractation affiché (14 jours minimum). */
  withdrawalDays?: number;
}

export interface SiteSettings {
  currency: 'EUR';
  /** Pays desservis (ISO), France par défaut. */
  countries: string[];
  shipping: { methods: ShippingMethod[]; freeFromCents?: number };
  legal: LegalInfo;
  /** Adresse qui reçoit « Nouvelle commande » et les messages du formulaire (sinon l'e-mail du compte). */
  notifyEmail?: string;
  /** Hébergeur (mentions légales), pré-rempli. */
  host: { name: string; address: string };
}

// ---------------------------------------------------------------- Commandes
export type OrderStatus = 'pending' | 'paid' | 'shipped' | 'cancelled' | 'expired' | 'refunded';

export interface OrderLine {
  productId: string;
  variantId: string;
  name: string;
  variantLabel?: string;
  qty: number;
  unitCents: number;
  image?: string;
}

export interface OrderAddress {
  name?: string;
  line1?: string;
  line2?: string;
  postalCode?: string;
  city?: string;
  country?: string;
}

export interface OrderCustomer {
  email?: string;
  name?: string;
  phone?: string;
}

/** Commande telle que l'app la récupère (`GET /api/site/orders`). */
export interface SiteOrder {
  id: string;
  number: number;
  status: OrderStatus;
  lines: OrderLine[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  shipping: { methodId: string; label: string; pickup?: boolean };
  customer: OrderCustomer;
  address?: OrderAddress;
  createdAt: string;
  paidAt?: string;
  shippedAt?: string;
  carrier?: string;
  tracking?: string;
  trackingUrl?: string;
}

/** Ligne de panier envoyée par le navigateur (prix jamais repris du navigateur). */
export interface CartLine {
  variantId: string;
  qty: number;
}
