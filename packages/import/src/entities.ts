/**
 * Description déclarative de chaque liste importable / exportable :
 * colonnes reconnues (synonymes FR), types, valeurs d'énumération, valeurs par défaut, doublons.
 * Ajouter une liste = ajouter une entrée ici (et son écriture dans l'app).
 * Le stock ne s'importe jamais comme une valeur : un « stock de départ » devient un mouvement d'inventaire (côté app).
 */
import { isPrecious, METAL_LABEL, type Metal } from '@orfesync/metals';
import { htmlToText } from './eshop';
import { matchOption, mergeOptions } from './match';
import { isBlank, norm, parseDate, parseNumber, splitFullName } from './normalize';
import type { AnyRecord, EntitySpec, EnumOption, ExportContext, FieldSpec, FieldType, ImportTable, Values } from './types';

const f = (key: string, label: string, type: FieldType, synonyms: string[] = [], extra: Partial<FieldSpec> = {}): FieldSpec => ({ key, label, type, synonyms, ...extra });
const o = (value: string, label: string, ...synonyms: string[]): EnumOption => ({ value, label, synonyms });
const s = (v: unknown) => (typeof v === 'string' ? v : '');
const clean = <T extends Record<string, unknown>>(x: T) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== '')) as T;

// ------------------------------------------------------------------ énumérations communes
export const METALS: EnumOption[] = [
  o('au', 'Or', 'or jaune', 'or rose', 'or blanc', 'or gris', 'gold', 'au', 'vermeil'),
  o('ag', 'Argent', 'sterling silver', 'argent massif', 'argent 925', 'argent sterling', 'sterling', 'silver', 'ag'),
  o('pt', 'Platine', 'platinum', 'pt'),
  o('pd', 'Palladium', 'pd'),
  o('brass', 'Laiton', 'laiton dore', 'brass', 'bronze', 'fantaisie', 'plaque or', 'plaque', 'gold filled', 'gold-filled'),
  o('steel', 'Acier inoxydable', 'acier', 'inox', 'steel', 'acier chirurgical'),
  o('copper', 'Cuivre', 'copper'),
  o('other', 'Autre', 'autre', 'resine', 'bois', 'cuir', 'textile', 'tissu', 'perles', 'ceramique', 'email'),
];

const ADDRESS: FieldSpec[] = [
  f('address.line1', 'Adresse', 'text', ['adresse', 'rue', 'adresse postale', 'address', 'adresse 1', 'adresse ligne 1', 'address line 1', 'address 1', 'address1', 'street', 'street address', 'billing address1', 'billing address 1', 'shipping address1'], { example: '12 rue des Lices' }),
  f('address.line2', 'Complément d’adresse', 'text', ['complement d adresse', 'adresse 2', 'adresse ligne 2', 'address line 2', 'address 2', 'address2', 'billing address2'], { example: 'Bâtiment B' }),
  f('address.postalCode', 'Code postal', 'text', ['code postal', 'cp', 'postal code', 'zip', 'zip code', 'postcode', 'billing zip', 'shipping zip'], { example: '35000' }),
  f('address.city', 'Ville', 'text', ['ville', 'commune', 'localite', 'city', 'billing city', 'shipping city'], { example: 'Rennes' }),
];

const MODEL_CATEGORIES: EnumOption[] = [
  o('collier', 'Collier', 'colliers', 'sautoir', 'chaine', 'chaines', 'ras de cou', 'necklace'),
  o('bracelet', 'Bracelet', 'bracelets', 'jonc', 'manchette', 'gourmette'),
  o('bague', 'Bague', 'bagues', 'alliance', 'anneau', 'chevaliere', 'solitaire', 'ring'),
  o('boucles', "Boucles d'oreilles", 'boucles', 'boucle', 'boucles d oreilles', 'boucle d oreille', 'creoles', 'creole', 'puces', 'puce', 'pendants', 'dormeuses', 'earrings', 'bo'),
  o('cheville', 'Chaîne de cheville', 'cheville', 'bracelet de cheville'),
  o('pendentif', 'Pendentif', 'pendentifs', 'medaille', 'medailles', 'charm', 'breloque'),
  o('broche', 'Broche', 'broches', 'epingle'),
  o('porte_cles', 'Porte-clés', 'porte cles', 'porte cle', 'porte clef', 'bijou de sac'),
  o('autre', 'Autre', 'divers', 'accessoire'),
];

const PAYMENT: EnumOption[] = [
  o('card', 'Carte', 'cb', 'carte bancaire', 'carte bleue', 'sumup', 'tpe', 'visa'),
  o('transfer', 'Virement', 'vir', 'virement bancaire', 'prelevement', 'prlv', 'sepa', 'paypal'),
  o('cash', 'Espèces', 'especes', 'liquide', 'cash', 'esp'),
  o('cheque', 'Chèque', 'cheque', 'chq', 'check'),
  o('other', 'Autre', 'autre'),
];

const EXPENSE_CATEGORIES: EnumOption[] = [
  o('matiere', 'Matière (métal, pierres)', 'matiere', 'matieres premieres', 'metal', 'or', 'argent', 'pierres', 'gemmes', 'perles', 'apprets'),
  o('fournitures', 'Fournitures', 'fourniture', 'consommables', 'petit materiel'),
  o('outillage', 'Outillage', 'outils', 'outil', 'machine', 'materiel', 'equipement'),
  o('salons', 'Salons et marchés', 'salon', 'marche', 'marches', 'stand', 'emplacement', 'foire', 'expo', 'exposition'),
  o('garantie', 'Garantie et poinçonnage', 'garantie', 'poinconnage', 'poincon', 'bureau de garantie', 'essai'),
  o('emballage', 'Emballages', 'emballage', 'packaging', 'ecrins', 'ecrin', 'pochettes', 'boites'),
  o('transport', 'Transport, envois', 'transport', 'envoi', 'envois', 'poste', 'la poste', 'colissimo', 'livraison', 'frais de port', 'carburant', 'essence', 'train', 'deplacement'),
  o('logiciel', 'Logiciels, abonnements', 'logiciel', 'abonnement', 'abonnements', 'site', 'site internet', 'hebergement', 'shopify', 'etsy', 'squarespace', 'woocommerce', 'wordpress'),
  o('banque', 'Frais bancaires', 'banque', 'frais bancaires', 'commission', 'frais'),
  o('autre', 'Autre', 'divers', 'autres'),
];

// ------------------------------------------------------------------ helpers de champ
const fineness = (extra: Partial<FieldSpec> = {}) =>
  f('fineness', 'Titre (‰)', 'fineness', ['titre', 'titrage', 'carats', 'carat', 'purete', 'karat', 'titre millieme', 'aloi'], { hint: '750, 18k, 925, 92,5 %…', ...extra });
const metal = (extra: Partial<FieldSpec> = {}) => f('metal', 'Métal', 'enum', ['metal', 'matiere', 'materiau', 'matiere principale'], { options: METALS, ...extra });

/** Titre manquant d'un métal précieux : erreur (garantie, livre de police). */
function needFineness(rec: Record<string, unknown>): string[] {
  const m = rec.metal as Metal | undefined;
  if (isPrecious(m) && !rec.fineness) return [`Titre (‰) : obligatoire pour ${METAL_LABEL[m].toLowerCase()}`];
  if (!isPrecious(m)) delete rec.fineness;
  return [];
}

/** Libellé lisible d'une valeur d'énumération. */
export const optionLabel = (options: EnumOption[], v: unknown) => options.find((x) => x.value === v)?.label ?? (v === undefined ? '' : String(v));

// ------------------------------------------------------------------ entités
const clients: EntitySpec = {
  table: 'clients',
  label: 'Client',
  plural: 'Clients',
  description: 'Particuliers et boutiques (dépositaires), avec leurs coordonnées.',
  detect: ['clients', 'client', 'clientes', 'contacts', 'fichier client', 'boutiques', 'revendeurs', 'depositaires'],
  fields: [
    f('name', 'Nom', 'text', ['nom', 'nom de famille', 'lastname', 'last name', 'raison sociale', 'boutique', 'societe', 'enseigne', 'nom boutique'], { required: true, example: 'Durand' }),
    f('firstName', 'Prénom', 'text', ['prenom', 'firstname', 'first name'], { example: 'Camille' }),
    f('_fullName', 'Nom complet', 'text', ['nom complet', 'nom et prenom', 'prenom nom', 'client', 'cliente', 'contact', 'full name'], { importOnly: true, hint: '« Camille DURAND » est découpé en prénom et nom' }),
    f('kind', 'Type', 'enum', ['type', 'type de client', 'categorie', 'particulier ou pro'], {
      options: [
        o('b2c', 'Particulier', 'particulier', 'particuliere', 'client', 'cliente', 'b2c', 'prive'),
        o('b2b', 'Boutique / pro', 'boutique', 'pro', 'professionnel', 'revendeur', 'revendeuse', 'magasin', 'concept store', 'galerie', 'depositaire', 'b2b', 'entreprise', 'societe', 'bijouterie'),
      ],
      example: 'Particulier',
    }),
    f('email', 'E-mail', 'email', ['email', 'e mail', 'mail', 'courriel', 'adresse mail', 'adresse email'], { example: 'camille.durand@example.fr' }),
    f('phone', 'Téléphone', 'phone', ['telephone', 'tel', 'portable', 'mobile', 'phone', 'numero', 'phone number', 'billing phone', 'shipping phone'], { example: '06 12 34 56 78' }),
    ...ADDRESS,
    f('ringSizes', 'Tours de doigt', 'list', ['tour de doigt', 'tours de doigt', 'taille de bague', 'taille bague', 'tdd'], { example: '52, 54' }),
    f('birthday', 'Anniversaire', 'date', ['anniversaire', 'date de naissance', 'naissance', 'birthday'], { example: '14/03/1990' }),
    f('siret', 'SIRET', 'text', ['siret', 'siren', 'n siret'], { example: '' }),
    f('tvaIntra', 'TVA intracommunautaire', 'text', ['tva intra', 'tva intracommunautaire', 'n tva', 'numero de tva', 'vat']),
    f('consentMarketing', 'Accepte les nouvelles', 'bool', ['newsletter', 'accepte la newsletter', 'optin', 'opt in', 'consentement', 'accepte les e mails', 'accepts marketing', 'email marketing', 'newsletter subscriber', 'email subscriber', 'subscriber'], { example: 'Oui' }),
    f('notes', 'Notes', 'longtext', ['notes', 'note', 'commentaire', 'commentaires', 'remarques', 'observations', 'infos'], { example: 'Aime l’or rose' }),
  ],
  defaults: () => ({ kind: 'b2c' }),
  finalize(rec, v) {
    if (!rec.name && v._fullName) {
      const n = splitFullName(v._fullName);
      rec.name = n.lastName;
      if (!rec.firstName && n.firstName) rec.firstName = n.firstName;
    }
    if (v.kind === undefined && (rec.siret || rec.tvaIntra)) rec.kind = 'b2b';
    if (typeof rec.siret === 'string') rec.siret = rec.siret.replace(/\s/g, '');
    if (!rec.name && rec.email) rec.name = String(rec.email).split('@')[0];
    return { errors: rec.name ? [] : ['Nom manquant'] };
  },
  dedupeKey: (r) => (r.email ? `e:${norm(r.email)}` : r.name ? `n:${norm(r.name)}|${norm(r.firstName)}` : undefined),
  title: (r) => [s(r.firstName), s(r.name)].filter(Boolean).join(' ') || 'Sans nom',
};

/** Première adresse d'image https d'une cellule (Squarespace : plusieurs adresses séparées par des espaces). */
export function firstImageUrl(cell: string): string | undefined {
  return imageUrls(cell)[0];
}

/** Nombre maximal de photos reprises par modèle. */
export const MAX_MODEL_PHOTOS = 10;

/**
 * Toutes les images d'une cellule (`Hosted Image URLs` de Squarespace : séparées par des espaces ou des retours à la
 * ligne ; WooCommerce : virgules), https seulement, sans doublon, dans l'ordre (la première = photo principale).
 */
export function imageUrls(cell: string): string[] {
  const out: string[] = [];
  for (const m of cell.matchAll(/https:\/\/[^\s,;"'<>]+/gi)) {
    const u = m[0].slice(0, 1000);
    if (!out.includes(u)) out.push(u);
    if (out.length >= MAX_MODEL_PHOTOS) break;
  }
  return out;
}

const catalog: EntitySpec = {
  table: 'catalog',
  label: 'Déclinaison',
  plural: 'Catalogue',
  description: 'Une ligne par déclinaison (taille, métal, finition) ; les lignes d’un même modèle forment le modèle.',
  detect: ['catalogue', 'catalog', 'produits', 'articles', 'modeles', 'collection', 'collections', 'tarifs', 'prix', 'products'],
  fields: [
    f('_model', 'Modèle', 'text', ['modele', 'nom', 'nom du modele', 'produit', 'nom du produit', 'article', 'designation', 'title', 'product', 'bijou', 'piece'], { required: true, hint: 'Lignes sans modèle = déclinaisons du modèle au-dessus', example: 'Créoles Lune' }),
    f('_collection', 'Collection', 'text', ['collection', 'gamme', 'ligne'], { example: 'Marée' }),
    f('_category', 'Catégorie', 'enum', ['categorie', 'type de bijou', 'type', 'famille', 'category', 'categories', 'product category'], { options: MODEL_CATEGORIES, hint: 'Vide = devinée d’après le nom (« Bague… », « Collier… »)', example: "Boucles d'oreilles" }),
    f('label', 'Déclinaison', 'text', ['declinaison', 'variante', 'variant', 'option', 'option1 value', 'option value 1', 'option 1', 'option2 value', 'option value 2', 'version', 'coloris', 'couleur'], { hint: 'Vide = « Unique »', example: 'Argent' }),
    f('size', 'Taille', 'text', ['taille', 'tour de doigt', 'longueur', 'diametre', 'size'], { example: '' }),
    metal({ example: 'Argent' }),
    fineness({ example: 925 }),
    f('finish', 'Finition', 'text', ['finition', 'dorure', 'traitement', 'aspect'], { example: 'Martelé' }),
    f('refWeightMg', 'Poids (g)', 'weight', ['poids', 'poids g', 'poids en g', 'poids en grammes', 'grammes', 'weight', 'poids moyen'], { example: '3,2' }),
    f('pricePublicCents', 'Prix public TTC', 'money', ['prix', 'prix public', 'prix ttc', 'prix de vente', 'prix public ttc', 'pvp', 'price', 'variant price', 'prix client', 'tarif'], { example: '69' }),
    f('priceProCents', 'Prix pro', 'money', ['prix pro', 'prix revendeur', 'prix de gros', 'prix boutique', 'wholesale', 'prix ht revendeur', 'prix depot', 'prix pro ht'], { hint: 'Vide = calculé avec vos coefficients', example: '34,50' }),
    f('sku', 'Référence', 'text', ['reference', 'ref', 'sku', 'code', 'code article', 'variant sku'], { example: 'CRL-AG' }),
    f('_stock', 'Stock (pièces)', 'text', ['stock', 'quantite en stock', 'inventory quantity', 'variant inventory qty', 'en stock', 'stock actuel', 'qte en stock'], { importOnly: true, hint: 'Crée ces pièces à l’atelier (inventaire) ; « illimité » = aucune', example: 1 }),
    f('_eshopProduct', 'ID produit (boutique en ligne)', 'text', ['product id non editable', 'product id'], { importOnly: true, hint: 'Gardé pour mettre à jour la boutique ensuite' }),
    f('_eshopVariant', 'ID variante (boutique en ligne)', 'text', ['variant id non editable', 'variant id'], { importOnly: true }),
    f('_eshopHandle', 'Adresse produit (boutique en ligne)', 'text', ['url handle', 'handle', 'product url'], { importOnly: true }),
    f('_image', 'Photo (adresse web)', 'text', ['hosted image urls', 'hosted image url', 'image src', 'images', 'image', 'image1', 'photo', 'photos', 'url image', 'url photo', 'lien photo', 'image url', 'product image url'], { importOnly: true, hint: 'Toutes les images (10 au plus) : photos du modèle, la première en tête' }),
    f('laborMinutes', 'Temps de travail (min)', 'int', ['temps', 'temps de travail', 'minutes', 'main d oeuvre', 'mo', 'duree'], { example: 45 }),
    f('_description', 'Description', 'longtext', ['description', 'descriptif', 'body', 'texte', 'body html'], { example: 'Créoles martelées à la main.' }),
  ],
  inherit: { by: '_model', keys: ['_collection', '_category', '_description', '_eshopProduct', '_eshopHandle', '_image'] },
  defaults: () => ({ label: 'Unique', priceMode: 'manual', pricePublicCents: 0 }),
  finalize(rec, v, ctx) {
    const model = s(v._model).replace(/\s+/g, ' ').trim();
    // Collection entre guillemets dans le nom (« Bague Galet "Collection Rivage" Hiver 2026 »)
    const quoted = model.match(/["“«]\s*([^"”»]{2,60}?)\s*["”»]/)?.[1]?.replace(/^collection\s+/i, '');
    const category = v._category ?? matchOption(model.split(/["“«,(]/)[0], mergeOptions(ctx.categories, MODEL_CATEGORIES));
    const stockRaw = v._stock;
    const unlimited = typeof stockRaw === 'string' && /illimit|unlimited|infini/i.test(stockRaw);
    const stockN = isBlank(stockRaw) || unlimited ? 0 : parseNumber(stockRaw);
    const eshop = ctx.platform && (v._eshopProduct || v._eshopVariant || v._eshopHandle)
      ? clean({ platform: ctx.platform, productId: s(v._eshopProduct) || undefined, variantId: s(v._eshopVariant) || undefined, handle: s(v._eshopHandle).replace(/^.*\//, '') || undefined })
      : undefined;
    if (eshop) rec.eshop = eshop;
    if (!rec.label) rec.label = rec.size ? String(rec.size) : 'Unique';
    if (rec.priceProCents === undefined) rec.priceProCents = Math.round(Number(rec.pricePublicCents ?? 0) * ctx.proRatio);
    const warnings = rec.pricePublicCents ? [] : ['Prix public vide : 0 €'];
    return {
      errors: [...(model ? [] : ['Modèle manquant']), ...needFineness(rec), ...(stockN === null || (stockN ?? 0) < 0 ? [`Stock illisible « ${String(stockRaw).slice(0, 20)} »`] : [])],
      warnings,
      meta: clean({
        model, collection: s(v._collection).trim() || quoted || undefined, category, stock: stockN ? Math.round(stockN) : undefined,
        online: ctx.platform ? true : undefined,
        imageUrls: imageUrls(s(v._image)).length ? imageUrls(s(v._image)) : undefined,
        description: (/<[a-z]/i.test(s(v._description)) ? htmlToText(s(v._description)) : s(v._description).trim()) || undefined,
      }),
    };
  },
  dedupeKey: (r, meta) => (meta?.model ? `${norm(meta.model)}|${norm(r.label)}|${norm(r.size)}` : undefined),
  altKeys: (r) => {
    const e = r.eshop as { platform?: string; variantId?: string } | undefined;
    return [...(e?.platform && e.variantId ? [`sv:${e.platform}:${norm(e.variantId)}`] : []), ...(r.sku ? [`sku:${norm(r.sku)}`] : [])];
  },
  exportValue(rec, key, ctx) {
    const m = ctx.get('models', rec.modelId as string);
    if (key === '_model') return m?.name;
    if (key === '_collection') return m?.collection;
    if (key === '_category') return (m?.category ? ctx.categoryLabel?.(String(m.category)) : undefined) ?? optionLabel(MODEL_CATEGORIES, m?.category);
    if (key === '_description') return m?.description;
    return undefined;
  },
  title: (r, meta) => [s(meta?.model), r.label !== 'Unique' ? s(r.label) : '', s(r.size)].filter(Boolean).join(' · '),
};

const materials: EntitySpec = {
  table: 'materials',
  label: 'Matière',
  plural: 'Matières',
  description: 'Métaux, fournitures (apprêts, pierres, perles) et emballages, avec un stock de départ facultatif.',
  detect: ['matieres', 'matiere', 'stock matiere', 'fournitures', 'apprets', 'inventaire', 'metaux', 'emballages'],
  fields: [
    f('name', 'Nom', 'text', ['nom', 'matiere', 'designation', 'article', 'produit', 'libelle', 'description'], { required: true, example: 'Fil argent 925 rond 0,8 mm' }),
    f('kind', 'Type', 'enum', ['type', 'categorie', 'famille'], {
      options: [
        o('metal', 'Métal', 'metal', 'metaux', 'metal precieux', 'or', 'argent'),
        o('supply', 'Fourniture', 'fourniture', 'fournitures', 'appret', 'apprets', 'pierre', 'pierres', 'perle', 'perles', 'gemme', 'composant', 'consommable'),
        o('packaging', 'Emballage', 'emballage', 'emballages', 'packaging', 'ecrin', 'pochette', 'boite'),
      ],
      hint: 'Déduit du métal s’il est vide',
      example: 'Métal',
    }),
    metal({ example: 'Argent' }),
    fineness({ example: 925 }),
    f('form', 'Forme', 'enum', ['forme', 'format', 'conditionnement'], {
      options: [
        o('wire', 'Fil', 'fil', 'fils'), o('sheet', 'Plaque', 'plaque', 'feuille', 'tole'), o('tube', 'Tube', 'tube'), o('chain', 'Chaîne', 'chaine', 'chaines'),
        o('grain', 'Grenaille', 'grenaille', 'grain', 'granules'), o('ingot', 'Lingot', 'lingot', 'lingotin'), o('scrap', 'Vieux bijoux et chutes', 'chutes', 'dechets', 'vieux bijoux', 'debris', 'limaille'),
        o('other', 'Autre', 'autre'),
      ],
      example: 'Fil',
    }),
    f('dimensions', 'Dimensions', 'text', ['dimensions', 'dimension', 'taille', 'diametre', 'epaisseur', 'calibre'], { example: '0,8 mm' }),
    f('unit', 'Unité', 'enum', ['unite', 'unit', 'u'], {
      options: [o('mg', 'Grammes', 'g', 'gr', 'gramme', 'grammes', 'poids', 'mg'), o('piece', 'Pièces', 'piece', 'pieces', 'pc', 'pcs', 'unite', 'unites', 'u', 'nombre'), o('cm', 'Centimètres', 'cm', 'centimetre', 'centimetres', 'longueur')],
      hint: 'Grammes pour un métal, pièces sinon',
      example: 'Grammes',
    }),
    f('_stock', 'Stock de départ', 'number', ['stock', 'stock de depart', 'stock initial', 'quantite', 'qte', 'qty', 'en stock', 'poids en stock', 'stock actuel', 'quantite en stock'], { importOnly: true, hint: 'Grammes, pièces ou cm selon l’unité ; écrit comme un inventaire', example: '42,5' }),
    f('_stockNow', 'Stock actuel', 'number', [], { exportOnly: true }),
    f('alertThreshold', 'Seuil d’alerte', 'number', ['seuil', 'seuil d alerte', 'alerte', 'stock mini', 'stock minimum', 'minimum'], { hint: 'Même unité que le stock', example: '10' }),
    f('defaultUnitCostCents', 'Coût unitaire', 'money', ['cout', 'cout unitaire', 'prix d achat', 'prix unitaire', 'prix au gramme', 'prix achat', 'pu'], { hint: '€ par gramme (métal) ou par unité', example: '1,10' }),
  ],
  defaults: () => ({}),
  finalize(rec, v) {
    const m = rec.metal as Metal | undefined;
    if (!rec.kind) rec.kind = m && m !== 'other' ? 'metal' : 'supply';
    if (!rec.unit) rec.unit = rec.kind === 'metal' ? 'mg' : 'piece';
    if (rec.kind === 'metal' && !m) rec.metal = 'other';
    const toUnit = (n: number) => Math.round(rec.unit === 'mg' ? n * 1000 : n);
    const errors = rec.kind === 'metal' ? needFineness(rec) : [];
    if (!rec.name && rec.metal) rec.name = `${METAL_LABEL[rec.metal as Metal]}${rec.fineness ? ` ${rec.fineness} ‰` : ''}`;
    if (!rec.name) errors.push('Nom manquant');
    if (typeof rec.alertThreshold === 'number') rec.alertThreshold = toUnit(rec.alertThreshold);
    const stock = typeof v._stock === 'number' ? toUnit(v._stock) : undefined;
    if (stock !== undefined && stock < 0) errors.push('Stock de départ négatif');
    return { errors, meta: stock ? { initialQty: stock } : undefined };
  },
  dedupeKey: (r) => (r.name ? norm(r.name) : undefined),
  exportValue(rec, key, ctx) {
    if (key !== '_stockNow') return undefined;
    const q = Number(ctx.computed('materials', rec, key) ?? 0);
    return rec.unit === 'mg' ? q / 1000 : q;
  },
  title: (r) => s(r.name),
};

const pieces: EntitySpec = {
  table: 'pieces',
  label: 'Pièce',
  plural: 'Pièces',
  description: 'Bijoux déjà fabriqués (stock de départ), entrés à l’atelier par un inventaire.',
  detect: ['pieces', 'piece', 'stock', 'bijoux', 'inventaire bijoux', 'stock bijoux'],
  fields: [
    f('label', 'Désignation', 'text', ['designation', 'nom', 'libelle', 'bijou', 'piece', 'article', 'produit', 'description'], { required: true, example: 'Bague Galet argent' }),
    f('ref', 'Référence', 'text', ['reference', 'ref', 'numero', 'n', 'code', 'sku', 'id'], { hint: 'Vide = attribuée automatiquement', example: '' }),
    f('_model', 'Modèle', 'text', ['modele', 'nom du modele', 'collection modele'], { hint: 'Rattache la pièce à un modèle du catalogue', example: 'Bague Galet' }),
    metal({ example: 'Argent' }),
    fineness({ example: 925 }),
    f('realWeightMg', 'Poids (g)', 'weight', ['poids', 'poids reel', 'poids g', 'grammes', 'weight'], { example: '4,1' }),
    f('pricePublicCents', 'Prix public TTC', 'money', ['prix', 'prix public', 'prix ttc', 'prix de vente', 'pvp', 'price', 'tarif'], { example: '85' }),
    f('priceProCents', 'Prix pro', 'money', ['prix pro', 'prix revendeur', 'prix de gros', 'prix boutique', 'wholesale', 'prix depot'], { hint: 'Vide = calculé avec vos coefficients', example: '' }),
    f('costCents', 'Coût de revient', 'money', ['cout', 'cout de revient', 'prix de revient', 'cout matiere', 'prix d achat'], { example: '21' }),
    f('hallmarked', 'Poinçonnée', 'bool', ['poinconnee', 'poincon', 'poinconne', 'garantie', 'insculpee'], { example: 'Oui' }),
    f('recycled', 'Matière recyclée', 'bool', ['recycle', 'recyclee', 'matiere recyclee', 'or recycle', 'argent recycle'], { example: 'Non' }),
    f('_qty', 'Quantité', 'int', ['quantite', 'qte', 'qty', 'nombre', 'stock', 'nb'], { importOnly: true, hint: 'Plus de 1 = série non suivie à l’unité', example: 1 }),
    f('_status', 'Statut', 'text', [], { exportOnly: true }),
    f('_place', 'Emplacement', 'text', [], { exportOnly: true }),
  ],
  defaults: () => ({ hallmarked: false, photoBlobIds: [], pricePublicCents: 0 }),
  finalize(rec, v, ctx) {
    const errors = needFineness(rec);
    const warnings: string[] = [];
    if (rec.priceProCents === undefined) rec.priceProCents = Math.round(Number(rec.pricePublicCents ?? 0) * ctx.proRatio);
    const model = s(v._model).trim();
    if (model) {
      const id = ctx.resolve('model', model);
      if (id) rec.modelId = id;
      else warnings.push(`Modèle « ${model.slice(0, 40)} » introuvable — pièce importée sans modèle`);
    }
    const qty = typeof v._qty === 'number' ? v._qty : 1;
    if (qty < 1) errors.push('Quantité nulle');
    if (qty > 1) rec.seriesQty = qty;
    if (typeof rec.ref === 'string') rec.ref = rec.ref.trim().toUpperCase();
    return { errors, warnings, meta: { qty } };
  },
  dedupeKey: (r) => (r.ref ? `r:${norm(r.ref)}` : undefined),
  exportValue: (rec, key, ctx) => (key === '_model' ? ctx.get('models', rec.modelId as string)?.name : ctx.computed('pieces', rec, key)),
  title: (r) => [s(r.ref), s(r.label)].filter(Boolean).join(' · '),
};

const expenses: EntitySpec = {
  table: 'expenses',
  label: 'Dépense',
  plural: 'Dépenses',
  description: 'Vos achats et frais (cahier de dépenses, relevé, export comptable).',
  detect: ['depenses', 'depense', 'achats', 'frais', 'charges', 'livre des achats', 'registre des achats', 'compta', 'comptabilite'],
  fields: [
    f('date', 'Date', 'date', ['date', 'date d achat', 'date de paiement', 'date operation', 'jour'], { required: true, example: '05/11/2026' }),
    f('supplier', 'Fournisseur', 'text', ['fournisseur', 'tiers', 'magasin', 'chez', 'vendeur', 'beneficiaire', 'societe'], { example: 'Comptoir des métaux' }),
    f('label', 'Libellé', 'text', ['libelle', 'description', 'objet', 'designation', 'detail', 'intitule', 'nature', 'motif'], { example: 'Fil argent 925' }),
    f('category', 'Catégorie', 'enum', ['categorie', 'poste', 'type', 'compte', 'nature de depense', 'rubrique'], { options: EXPENSE_CATEGORIES, hint: 'Vide = « Autre »', example: 'Matière' }),
    f('amountCents', 'Montant TTC', 'money', ['montant', 'montant ttc', 'total', 'total ttc', 'prix', 'somme', 'debit', 'depense', 'ttc', 'amount'], { required: true, example: '84,90' }),
    f('method', 'Moyen de paiement', 'enum', ['moyen de paiement', 'paiement', 'mode de paiement', 'reglement', 'mode de reglement', 'payment'], { options: PAYMENT, hint: 'Vide = carte', example: 'Carte' }),
  ],
  defaults: () => ({ category: 'autre', method: 'card' }),
  finalize(rec) {
    if (typeof rec.amountCents === 'number') rec.amountCents = Math.abs(rec.amountCents);
    if (!rec.label) rec.label = rec.supplier || optionLabel(EXPENSE_CATEGORIES, rec.category);
    if (!rec.supplier) rec.supplier = '';
    return { errors: rec.amountCents === 0 ? ['Montant nul'] : [] };
  },
  dedupeKey: (r) => (r.date && r.amountCents !== undefined ? `${r.date}|${r.amountCents}|${norm(r.label)}` : undefined),
  title: (r) => s(r.label),
};

const suppliers: EntitySpec = {
  table: 'suppliers',
  label: 'Fournisseur',
  plural: 'Fournisseurs',
  description: 'Vos fournisseurs de métal, d’apprêts et d’emballages.',
  detect: ['fournisseurs', 'fournisseur', 'suppliers', 'grossistes'],
  fields: [
    f('name', 'Nom', 'text', ['nom', 'fournisseur', 'societe', 'raison sociale', 'entreprise', 'enseigne'], { required: true, example: 'Comptoir des métaux' }),
    f('email', 'E-mail', 'email', ['email', 'e mail', 'mail', 'courriel'], { example: 'contact@example.fr' }),
    f('phone', 'Téléphone', 'phone', ['telephone', 'tel', 'portable', 'phone'], { example: '01 23 45 67 89' }),
    ...ADDRESS,
  ],
  defaults: () => ({ kind: 'supplier' }),
  dedupeKey: (r) => (r.name ? norm(r.name) : undefined),
  title: (r) => s(r.name),
};

// ------------------------------------------------------------------ ventes en ligne
/** Date d'une commande : Etsy écrit mois/jour/année, les autres jour/mois ou ISO. */
function parseOrderDate(raw: unknown, platform?: string): string | null | undefined {
  const us = platform === 'etsy' && typeof raw === 'string' ? raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/) : null;
  if (us) return parseDate(`${us[3]!.length === 2 ? `20${us[3]}` : us[3]}-${us[1]!.padStart(2, '0')}-${us[2]!.padStart(2, '0')}`);
  return parseDate(raw);
}
/** « Taille:52,Couleur:Argent » (Etsy) ou « Taille: 52 » → « 52 Argent ». */
const variantText = (raw: unknown) => s(raw).split(/[,;\n]/).map((x) => x.replace(/^[^:]{1,30}:\s*/, '').trim()).filter(Boolean).join(' ').trim();

/** Acheteur d'une commande en ligne → éléments de fiche client (prénom / nom, e-mail, téléphone, adresse, accord). */
function buyerOf(name: unknown, v: Record<string, unknown>): Record<string, unknown> | undefined {
  const full = s(name).replace(/\s+/g, ' ').trim();
  const email = s(v._email).trim().toLowerCase();
  if (!full && !email) return undefined;
  const n = full ? splitFullName(full) : {};
  const address = clean({ line1: s(v._address).trim() || undefined, line2: s(v._address2).trim() || undefined, postalCode: s(v._zip).trim() || undefined, city: s(v._city).trim() || undefined });
  return clean({
    name: n.lastName || n.firstName || email.split('@')[0], firstName: n.lastName ? n.firstName : undefined, email: email || undefined,
    phone: s(v._phone).trim() || undefined, address: Object.keys(address).length ? address : undefined, consentMarketing: v._consent === true ? true : undefined,
  });
}

const eshopOrders: EntitySpec = {
  table: 'eshopOrders',
  label: 'Article vendu',
  plural: 'Ventes en ligne',
  description: 'Commandes de votre boutique en ligne (export Squarespace, Shopify, WooCommerce, Etsy…) : les pièces vendues sortent du stock.',
  detect: ['commandes', 'orders', 'ventes', 'ventes en ligne', 'e shop', 'eshop'],
  fields: [
    f('externalRef', 'N° de commande', 'text', ['n de commande', 'numero de commande', 'commande', 'order id', 'order number', 'order', 'name', 'order no', 'receipt id'], { required: true, example: '1042' }),
    f('_date', 'Date', 'text', ['date', 'date de commande', 'paid at', 'created at', 'order date', 'date de paiement', 'sale date', 'date paid'], { hint: 'Fichier Etsy : mois/jour/année', example: '05/12/2026' }),
    f('buyerName', 'Client', 'text', ['client', 'cliente', 'billing name', 'shipping name', 'nom', 'customer', 'acheteur', 'buyer', 'ship name', 'full name', 'customer name', 'billing full name'], { example: 'Camille Durand' }),
    f('_email', 'E-mail', 'email', ['email', 'e mail', 'mail', 'courriel'], { example: 'camille.durand@example.fr' }),
    f('_item', 'Article', 'text', ['article', 'lineitem name', 'product name', 'produit', 'item', 'designation', 'line item name', 'item name', 'title'], { required: true, example: 'Créoles Lune' }),
    f('_variant', 'Déclinaison', 'text', ['declinaison', 'lineitem variant', 'variant', 'variante', 'taille', 'lineitem options', 'variations'], { example: 'Argent' }),
    f('_sku', 'Référence (SKU)', 'text', ['sku', 'lineitem sku', 'reference', 'ref', 'item sku', 'product sku', 'ugs'], { hint: 'Retrouve la déclinaison du catalogue', example: 'CRL-AG' }),
    f('_qty', 'Quantité', 'int', ['quantite', 'lineitem quantity', 'quantity', 'qte', 'qty'], { example: 1 }),
    f('_price', 'Prix unitaire TTC', 'money', ['prix', 'lineitem price', 'prix unitaire', 'unit price', 'price', 'item price', 'item cost'], { example: '69' }),
    f('_method', 'Paiement', 'text', ['paiement', 'payment method', 'moyen de paiement', 'gateway', 'mode de paiement', 'payment type', 'payment method title'], { hint: 'Virement, chèque, espèces reconnus ; tout le reste = carte (paiement en ligne)' }),
    f('_status', 'Statut du paiement', 'text', ['financial status', 'payment status', 'statut', 'statut du paiement', 'etat', 'status', 'order status'], { hint: 'Remboursée, annulée : ignorée' }),
    f('_canceled', 'Annulée le', 'text', ['canceled at', 'cancelled at', 'annulee le', 'annulation']),
    // Coordonnées de l'acheteur : fiche client créée ou complétée (docs/11_ESHOP.md §4)
    f('_phone', 'Téléphone', 'phone', ['billing phone', 'telephone', 'tel', 'phone', 'shipping phone', 'phone number'], { importOnly: true }),
    f('_address', 'Adresse', 'text', ['billing address1', 'billing address 1', 'billing address', 'billing street', 'adresse de facturation', 'adresse', 'shipping address1', 'shipping address 1', 'shipping street'], { importOnly: true }),
    f('_address2', 'Complément d’adresse', 'text', ['billing address2', 'billing address 2', 'complement d adresse'], { importOnly: true }),
    f('_zip', 'Code postal', 'text', ['billing zip', 'billing postal code', 'billing postcode', 'code postal', 'shipping zip', 'shipping postal code'], { importOnly: true }),
    f('_city', 'Ville', 'text', ['billing city', 'ville', 'shipping city'], { importOnly: true }),
    f('_consent', 'Accepte les nouvelles', 'bool', ['accepts marketing', 'newsletter', 'newsletter subscriber', 'email marketing', 'accepte la newsletter'], { importOnly: true }),
  ],
  inherit: { by: 'externalRef', keys: ['_date', 'buyerName', '_email', '_method', '_status', '_canceled', '_phone', '_address', '_address2', '_zip', '_city', '_consent'] },
  defaults: () => ({ method: 'card' }),
  finalize(rec, v, ctx) {
    const errors: string[] = [];
    const date = parseOrderDate(v._date, ctx.platform);
    if (date === null) errors.push(`Date illisible « ${s(v._date).slice(0, 30)} »`);
    const m = matchOption(v._method, PAYMENT);
    rec.method = m === 'transfer' || m === 'cash' || m === 'cheque' ? m : 'card';
    const status = norm(v._status);
    if (/refunded|rembours|voided|annul|cancel|failed|echou/.test(status) && !/partial|partiel/.test(status)) errors.push('Commande remboursée ou annulée : ignorée');
    else if (!isBlank(v._canceled)) errors.push('Commande annulée : ignorée');
    if (/pending|attente|unpaid|impaye|on hold/.test(status)) errors.push('Paiement non reçu : ignorée');
    const qty = typeof v._qty === 'number' ? v._qty : 1;
    if (qty < 1) errors.push('Quantité nulle');
    if (typeof rec.externalRef === 'string') rec.externalRef = rec.externalRef.replace(/^#/, '').trim();
    return {
      errors,
      meta: clean({
        date: date ?? undefined, email: v._email, item: s(v._item).trim(), variant: variantText(v._variant) || undefined, sku: s(v._sku).trim() || undefined, qty, priceCents: v._price,
        buyer: buyerOf(rec.buyerName, v),
      }),
    };
  },
  repeatable: true,
  dedupeKey: (r, meta) => (r.externalRef ? `o:${norm(r.externalRef)}|${norm(meta?.sku ?? meta?.item)}|${norm(meta?.variant)}` : undefined),
  title: (r, meta) => `#${s(r.externalRef)} · ${[s(meta?.item), s(meta?.variant)].filter(Boolean).join(' — ')}`,
};

// ------------------------------------------------------------------ export seulement
const ORDER_TYPES: EnumOption[] = [o('creation', 'Création'), o('custom', 'Sur mesure'), o('transformation', 'Transformation'), o('repair', 'Réparation')];
const ORDER_STATUS: EnumOption[] = [o('open', 'En cours'), o('ready', 'Prête'), o('delivered', 'Livrée'), o('cancelled', 'Annulée')];
const clientOf = (rec: AnyRecord, ctx: ExportContext) => {
  const c = ctx.get('clients', rec.clientId as string);
  return c ? [s(c.firstName), s(c.name)].filter(Boolean).join(' ') : '';
};

const orders: EntitySpec = {
  table: 'orders',
  label: 'Commande',
  plural: 'Commandes',
  description: 'Commandes, sur-mesure et réparations.',
  exportOnly: true,
  detect: [],
  fields: [
    f('number', 'Numéro', 'text'), f('createdAt', 'Créée le', 'date'), f('_client', 'Client', 'text'), f('title', 'Objet', 'text'),
    f('type', 'Type', 'enum', [], { options: ORDER_TYPES }), f('status', 'Statut', 'enum', [], { options: ORDER_STATUS }),
    f('dueDate', 'À livrer le', 'date'), f('_progress', 'Avancement', 'text'), f('notes', 'Notes', 'longtext'),
  ],
  defaults: () => ({}),
  exportValue(rec, key, ctx) {
    if (key === '_client') return clientOf(rec, ctx);
    const steps = (rec.steps as { done: boolean }[] | undefined) ?? [];
    return steps.length ? `${steps.filter((x) => x.done).length}/${steps.length} étapes` : '';
  },
  title: (r) => s(r.title),
};

const INVOICE_KIND: EnumOption[] = [o('quote', 'Devis'), o('invoice', 'Facture'), o('credit_note', 'Avoir'), o('deposit', 'Acompte')];
const INVOICE_STATUS: EnumOption[] = [o('draft', 'Brouillon'), o('issued', 'Émise'), o('paid', 'Payée'), o('cancelled', 'Annulée')];

const invoices: EntitySpec = {
  table: 'invoices',
  label: 'Document',
  plural: 'Factures et devis',
  description: 'Devis, factures, acomptes et avoirs.',
  exportOnly: true,
  detect: [],
  fields: [
    f('kind', 'Type', 'enum', [], { options: INVOICE_KIND }), f('number', 'Numéro', 'text'), f('issuedAt', 'Date', 'date'), f('dueAt', 'Échéance', 'date'),
    f('_client', 'Client', 'text'), f('_total', 'Total TTC', 'money'), f('_paid', 'Encaissé', 'money'), f('status', 'Statut', 'enum', [], { options: INVOICE_STATUS }),
    f('note', 'Note', 'longtext'),
  ],
  defaults: () => ({}),
  exportValue(rec, key, ctx) {
    if (key === '_client') {
      const snap = rec.clientSnapshot as { name?: string } | undefined;
      return snap?.name ?? clientOf(rec, ctx);
    }
    return ctx.computed('invoices', rec, key);
  },
  title: (r) => s(r.number) || 'Brouillon',
};

export const ENTITIES: Record<ImportTable, EntitySpec> = { clients, catalog, materials, pieces, expenses, suppliers, eshopOrders, orders, invoices };

/** Listes importables, dans l'ordre d'affichage. */
export const IMPORTABLE: ImportTable[] = ['catalog', 'pieces', 'materials', 'clients', 'expenses', 'suppliers', 'eshopOrders'];

export { MODEL_CATEGORIES };

// ------------------------------------------------------------------ chemins
export function getPath(rec: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), rec);
}
export function setPath(rec: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split('.');
  let cur = rec;
  for (const k of keys.slice(0, -1)) {
    if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[keys.at(-1)!] = value;
}

export type { Values };
