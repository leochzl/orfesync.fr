/**
 * Atelier d'exemple du site (docs/8_SITE_SCENE_3D.md §6) : « Atelier des Lices », Rennes — atelier FICTIF.
 * Une seule source pour les écrans de la scène 3D, les textes des pages fonctionnalités et les futures captures.
 * Les chiffres se tiennent entre eux (l'achat alimente la fonte, la fonte le lot, le lot le dépôt…).
 * Cours des métaux : valeurs d'exemple, pas un cours réel.
 */

export const DEMO = {
  atelier: 'Atelier des Lices',
  city: 'Rennes',
  maker: 'Maëlle Le Goff',
  firstName: 'Maëlle',
  initials: 'ML',
  /** Jour affiché dans les écrans. */
  dayLabel: 'Mardi 9 décembre',
  dayShort: 'mar. 9 déc.',

  /** Cours d'exemple, en euros par gramme de métal fin. */
  prices: { gold: 98.5, silver: 1.18, updated: '9 déc. · 9 h 00' },

  /** Ma journée (portable, station 0). */
  today: {
    orders: [
      { client: 'Claire D.', what: 'Alliance gravée, or 750', step: 'Polissage', due: 'ven. 12' },
      { client: 'Yann P.', what: 'Transformation : chevalière → pendentif', step: 'Matière reçue', due: '18 déc.' },
      { client: 'Inès B.', what: 'Bague « Lices » T56, argent 925', step: 'À expédier', due: 'aujourd’hui' },
    ],
    deposit: { shop: 'Galets & Cie', city: 'Saint-Malo', due: '2 janv.', pieces: 14 },
    unpaid: { count: 2, total: '268,00 €' },
    fair: { name: 'Marché de Noël des Lices', date: 'sam. 13 déc.', pieces: 42 },
    lowStock: { item: 'Fil argent 925 · 1 mm', left: '12 g' },
    urssaf: { month: 'novembre', sales: '2 140,00 €', services: '180,00 €' },
  },

  /** Achat à un particulier (téléphone, station 1). Total pesé = 18,42 g. */
  purchase: {
    seller: 'Mme Jeanne R.',
    id: 'CNI ··· 4821',
    lines: [
      { what: 'Bague or jaune', metal: 'Au 750', grams: '3,12 g', price: '161,00 €' },
      { what: 'Chaîne cassée', metal: 'Ag 925', grams: '11,40 g', price: '8,00 €' },
      { what: 'Boucles (paire)', metal: 'Ag 925', grams: '3,90 g', price: '3,00 €' },
    ],
    weight: '18,42 g',
    total: '172,00 €',
    payment: 'Virement',
  },

  /** Fonte n° 12 (téléphone, station 2) : l'argent de l'achat + des chutes d'atelier. */
  melt: {
    number: 12,
    inputs: [
      { what: 'Chaîne cassée (achat 9 déc.)', metal: 'Ag 925', grams: '11,40 g' },
      { what: 'Boucles (achat 9 déc.)', metal: 'Ag 925', grams: '3,90 g' },
      { what: 'Chutes d’atelier', metal: 'Ag 925', grams: '26,80 g' },
    ],
    totalIn: '42,10 g',
    output: { what: 'Lingot', metal: 'Ag 925', grams: '41,32 g' },
    loss: { grams: '0,78 g', pct: '1,9 %' },
  },

  /** Lot de fabrication (portable, station 3) : tiré du lingot de la fonte n° 12. */
  batch: {
    ref: 'Lot 2026-031',
    model: 'Jonc martelé',
    collection: 'Hiver 2026',
    sizes: [['T50', 1], ['T52', 1], ['T54', 2], ['T56', 1], ['T58', 1]] as [string, number][],
    metal: 'Ag 925 · lingot F-12',
    used: '38,40 g',
    time: '4 h 30',
    unitCost: '34,30 €',
  },

  /** Coût de revient et prix au cours (portable, station 4) : Jonc martelé T54. */
  price: {
    model: 'Jonc martelé · T54',
    rows: [
      ['Matière : 6,40 g Ag 925 au cours', '6,99 €'],
      ['Fournitures : écrin, étiquette', '0,80 €'],
      ['Temps : 45 min × 32 €/h', '24,00 €'],
      ['Frais : polissage, emballage', '2,50 €'],
    ] as [string, string][],
    cost: '34,29 €',
    pro: { coef: '× 1,8', value: '62,00 €' },
    retail: { coef: '× 2,6', value: '89,00 €' },
    alert: 'Cours de l’or + 3,8 % depuis vos derniers prix : 2 modèles en or à revoir.',
  },

  /** Dépôt en boutique (portable, station 6) et retour de dépôt (téléphone, station 5). */
  deposit: {
    ref: 'Dépôt D-2026-07',
    shop: 'Galets & Cie',
    city: 'Saint-Malo',
    since: '2 oct.',
    due: '2 janv. 2027',
    commission: '30 %',
    value: '1 186,00 €',
    pieces: [
      { ref: 'P-0412', what: 'Jonc martelé T54', metal: 'Ag 925', price: '89 €', state: 'sold' },
      { ref: 'P-0413', what: 'Jonc martelé T56', metal: 'Ag 925', price: '89 €', state: 'here' },
      { ref: 'P-0398', what: 'Créoles « Lices »', metal: 'Ag 925', price: '74 €', state: 'here' },
      { ref: 'P-0377', what: 'Bague triple anneau T52', metal: 'Ag 925', price: '96 €', state: 'sold' },
      { ref: 'P-0371', what: 'Collier perle d’or', metal: 'Au 375', price: '148 €', state: 'here' },
      { ref: 'P-0366', what: 'Mono-boucle goutte', metal: 'Ag 925', price: '38 €', state: 'here' },
      { ref: 'P-0359', what: 'Chaîne de cheville', metal: 'Ag 925', price: '52 €', state: 'sold' },
    ] as { ref: string; what: string; metal: string; price: string; state: 'sold' | 'here' }[],
    sold: 5,
    scanned: 11,
    total: 14,
  },

  /** Photos d'un modèle prises au téléphone (station 11 ; section d'accueil « Photos »). */
  photos: {
    model: 'Bague « Lices »',
    collection: 'Hiver 2026',
    metal: 'Ag 925',
    stone: 'grenat',
    price: '96,00 €',
    left: 1,
    max: 10,
  },

  /**
   * Boutique en ligne (portable, station 10 ; section d'accueil). Échanges par fichiers (docs/11_ESHOP.md) :
   * commandes importées dans OrfèSync, fichier produits renvoyé à la boutique.
   */
  eshop: {
    platform: 'Squarespace',
    lastImport: '9 déc.',
    orders: 3,
    online: 18,
    toSend: 3,
    month: { count: 6, total: '512,00 €' },
    products: [
      { model: 'Créoles « Lices »', variant: 'Ag 925', price: '74,00 €', left: 2, state: 'ok' },
      { model: 'Jonc martelé', variant: 'T54', price: '89,00 €', left: 1, state: 'update' },
      { model: 'Bague triple anneau', variant: 'T52', price: '96,00 €', left: 0, state: 'update' },
      { model: 'Pendentif grain d’argent', variant: '—', price: '68,00 €', left: 3, state: 'add' },
      { model: 'Mono-boucle goutte', variant: 'Ag 925', price: '38,00 €', left: 4, state: 'ok' },
      { model: 'Alliance sur mesure', variant: '—', price: 'sur devis', left: 0, state: 'off' },
    ] as { model: string; variant: string; price: string; left: number; state: 'ok' | 'update' | 'add' | 'off' }[],
    /** Commandes importées (section d'accueil). */
    sales: [
      { n: '#1042', what: 'Jonc martelé T54', who: 'Lucie M.', price: '89,00 €' },
      { n: '#1043', what: 'Bague triple anneau T52', who: 'Hélène T.', price: '96,00 €' },
      { n: '#1044', what: 'Créoles « Lices »', who: 'Sarah K.', price: '74,00 €' },
    ],
  },

  /** Livre de police (portable, station 7, et registre en 3D). Format à faire valider par le bureau de garantie. */
  registry: [
    { n: '2026-088', date: '09/12', kind: 'Fonte', what: 'Fonte n° 12 → lingot', metal: 'Ag 925', grams: '41,32 g', who: '—', idDoc: '—', price: '—' },
    { n: '2026-087', date: '09/12', kind: 'Achat', what: 'Chaîne, boucles (paire)', metal: 'Ag 925', grams: '15,30 g', who: 'Mme Jeanne R.', idDoc: 'CNI ···4821', price: '11,00 €' },
    { n: '2026-086', date: '09/12', kind: 'Achat', what: 'Bague', metal: 'Au 750', grams: '3,12 g', who: 'Mme Jeanne R.', idDoc: 'CNI ···4821', price: '161,00 €' },
    { n: '2026-085', date: '08/12', kind: 'Vente', what: 'Alliance (fact. 2026-118)', metal: 'Au 750', grams: '3,05 g', who: 'Client particulier', idDoc: '—', price: '420,00 €' },
    { n: '2026-084', date: '05/12', kind: 'Achat', what: 'Grain (fournisseur)', metal: 'Ag 999', grams: '50,00 g', who: 'Fournisseur pro', idDoc: 'Fact. F-2291', price: '64,90 €' },
    { n: '2026-083', date: '04/12', kind: 'Vente', what: 'Créoles (fact. 2026-117)', metal: 'Ag 925', grams: '4,60 g', who: 'Galets & Cie', idDoc: 'Dépôt D-07', price: '74,00 €' },
  ],
} as const;

export type Demo = typeof DEMO;
