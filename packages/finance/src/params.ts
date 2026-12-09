/**
 * Paramètres fiscaux et sociaux DATÉS.
 *
 * ⚠ Aucune de ces valeurs n'est présentée comme certaine : ce sont les valeurs connues au 2026-01,
 * à faire valider par l'experte-comptable avant tout usage réel, et à revérifier chaque année
 * (loi de finances, LFSS, décrets). Chaque bloc indique la source à vérifier.
 */

export const PARAMS_KNOWN_AT = '2026-01';

export const PARAMS_DISCLAIMER =
  'Estimation calculée avec des paramètres connus au 2026-01 — à faire valider par l\'experte-comptable.';

/** Catégorie pour la contribution à la formation professionnelle (CFP). */
export type CfpCategory = 'artisan' | 'commercant';

export interface UrssafParamSet {
  /** Date d'effet (incluse). */
  validFrom: string;
  knownAt: string;
  /** Cotisations sociales micro-BIC, ventes de marchandises (%). */
  salesPct: number;
  /** Cotisations sociales micro-BIC, prestations de services artisanales/commerciales (%). */
  servicesPct: number;
  /** Versement libératoire de l'impôt sur le revenu (%). */
  liberatoireSalesPct: number;
  liberatoireServicesPct: number;
  /** CFP (%), appliquée au CA total. */
  cfpPct: Record<CfpCategory, number>;
  sources: string[];
}

/**
 * Taux URSSAF micro-entreprise BIC.
 * À faire valider par l'experte-comptable.
 * Sources à vérifier : autoentrepreneur.urssaf.fr (« Taux de cotisations ») ; CSS art. L613-7 et D613-4 ;
 * CGI art. 151-0 (versement libératoire) ; CGI art. 1609 quatervicies B (CFP).
 */
export const URSSAF_PARAMS: readonly UrssafParamSet[] = [
  {
    validFrom: '2024-01-01',
    knownAt: '2026-01',
    salesPct: 12.3,
    servicesPct: 21.2,
    liberatoireSalesPct: 1,
    liberatoireServicesPct: 1.7,
    cfpPct: { artisan: 0.3, commercant: 0.1 },
    sources: [
      'autoentrepreneur.urssaf.fr — taux micro BIC (valeurs connues au 2026-01, à vérifier)',
      'CSS art. D613-4 (taux) — à vérifier',
      'CGI art. 151-0 (versement libératoire) — à vérifier',
      'CGI art. 1609 quatervicies B (CFP artisans 0,3 %, commerçants 0,1 %) — à vérifier',
    ],
  },
];

export interface AcreParamSet {
  /** S'applique aux activités débutées à partir de cette date. */
  activityStartFrom: string;
  /** Réduction des cotisations sociales (%) — ne s'applique ni à la CFP ni au versement libératoire. */
  reductionPct: number;
  source: string;
}

/**
 * ACRE micro-entrepreneur. À faire valider par l'experte-comptable.
 * Sources à vérifier : CSS art. L131-6-4 et D131-6-1 s. ; décret abaissant la réduction à 25 %
 * pour les débuts d'activité à compter du 2026-07-01 (valeur connue au 2026-01, à vérifier).
 */
export const ACRE_PARAMS: readonly AcreParamSet[] = [
  { activityStartFrom: '2020-01-01', reductionPct: 50, source: 'CSS art. L131-6-4 — à vérifier' },
  { activityStartFrom: '2026-07-01', reductionPct: 25, source: 'Décret 2025 (ACRE 25 % au 2026-07-01) — à vérifier' },
];

export interface ThresholdParamSet {
  /** Première année d'application. */
  fromYear: number;
  knownAt: string;
  /** Plafond micro : ventes + prestations (total) ≤ ce montant. */
  microSalesCapCents: number;
  /** Plafond micro : prestations seules ≤ ce montant. */
  microServicesCapCents: number;
  /** Franchise en base de TVA : seuil de base et seuil majoré, ventes (total CA en activité mixte). */
  vatSalesBaseCents: number;
  vatSalesMajorCents: number;
  /** Franchise en base de TVA : seuil de base et seuil majoré, prestations. */
  vatServicesBaseCents: number;
  vatServicesMajorCents: number;
  sources: string[];
}

/**
 * Plafonds micro-entreprise et seuils de franchise en base de TVA.
 * À faire valider par l'experte-comptable.
 * Sources à vérifier : CGI art. 50-0 (plafonds micro, révision triennale — montants 2026-2028 à vérifier) ;
 * CGI art. 293 B (franchise TVA, réforme LF 2025 : seuils 85 000 / 37 500 €, majorés 93 500 / 41 250 €).
 */
export const THRESHOLD_PARAMS: readonly ThresholdParamSet[] = [
  {
    fromYear: 2023,
    knownAt: '2026-01',
    microSalesCapCents: 18_870_000,
    microServicesCapCents: 7_770_000,
    vatSalesBaseCents: 9_190_000,
    vatSalesMajorCents: 10_100_000,
    vatServicesBaseCents: 3_680_000,
    vatServicesMajorCents: 3_910_000,
    sources: ['CGI art. 50-0 et 293 B (barème 2023-2024) — à vérifier'],
  },
  {
    fromYear: 2025,
    knownAt: '2026-01',
    microSalesCapCents: 18_870_000,
    microServicesCapCents: 7_770_000,
    vatSalesBaseCents: 8_500_000,
    vatSalesMajorCents: 9_350_000,
    vatServicesBaseCents: 3_750_000,
    vatServicesMajorCents: 4_125_000,
    sources: [
      'CGI art. 50-0 — plafonds micro 188 700 / 77 700 € (révision triennale au 2026-01-01 possible, à vérifier)',
      'CGI art. 293 B modifié par la LF 2025 — franchise TVA 85 000 / 37 500 €, majorés 93 500 / 41 250 € (à vérifier)',
    ],
  },
];

/** Part d'un plafond à partir de laquelle on alerte (« proche »). */
export const THRESHOLD_NEAR_PCT = 80;

/** TVA. Source à vérifier : CGI art. 278 s. À faire valider par l'experte-comptable. */
export const VAT_PARAMS = {
  knownAt: '2026-01',
  defaultRatePct: 20,
  ratesPct: [20, 10, 5.5, 2.1] as readonly number[],
  source: 'CGI art. 278 à 281 nonies — à vérifier',
} as const;

/**
 * Règles de mentions sur factures. À faire valider par l'experte-comptable.
 * Chaque règle porte sa source à vérifier.
 */
export const LEGAL_PARAMS = {
  knownAt: '2026-01',
  franchiseVat: {
    text: 'TVA non applicable, art. 293 B du CGI',
    source: 'CGI art. 293 B et art. 242 nonies A — à vérifier',
  },
  individualEntrepreneur: {
    suffix: 'EI',
    source: 'Loi n° 2022-172 du 14 février 2022 (C. com. art. L526-22 s.) et décret n° 2022-725 — à vérifier',
  },
  latePenalty: {
    defaultText: 'taux directeur de la BCE majoré de 10 points',
    source: 'C. com. art. L441-10 — à vérifier',
  },
  recoveryIndemnity: {
    amountCents: 4000,
    source: 'C. com. art. L441-10 et D441-5 — à vérifier',
  },
  noDiscount: {
    text: "Pas d'escompte pour paiement anticipé",
    source: 'C. com. art. L441-9 — à vérifier',
  },
  operationCategory: {
    /** Mention « catégorie de l'opération » (réforme de la facturation électronique) ; date d'effet à vérifier. */
    appliesFrom: '2026-09-01',
    source: 'CGI art. 242 nonies A modifié (facturation électronique) — date et périmètre à vérifier',
  },
} as const;

/** Préfixes de numérotation par type de document (choix produit, pas une règle légale). */
export const NUMBER_PREFIX = {
  invoice: 'F',
  credit_note: 'AV',
  quote: 'DV',
  deposit: 'AC',
} as const;

/** Échéances de relance par défaut (jours après la date d'échéance). Choix produit. */
export const DEFAULT_REMINDER_STEPS: readonly number[] = [7, 15, 30];
