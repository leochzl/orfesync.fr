/**
 * Atelier d'exemple FICTIF (mode démonstration) : « Atelier des Lices », Rennes.
 * Tout passe par les fonctions métier (journal, livre de police chaîné, numérotation) : aucune écriture brute
 * de mouvement ni d'écriture du livre. Rien n'est mis en file d'envoi (outbox), aucun appel réseau.
 *
 * Dates : beaucoup de fonctions métier horodatent avec `new Date()`. Pour étaler l'histoire sur ~4 mois,
 * `seedDemo` installe une horloge virtuelle (Date / Date.now) le temps du remplissage, puis rétablit la vraie.
 */
import { WORKSHOP_ID, type LocalStore, type Model, type Variant } from '@orfesync/db-local';
import type { PaymentMethod } from '@orfesync/stock';
import { useData } from '../data';
import { DEMO_VERSION } from './mode';
import { saveDataUrl, savePhoto } from '../blobs';
import { DEFAULT_WORKSHOP, ensureDeviceSeries, saveWorkshop } from '../domain/workshop';
import { createMaterial } from '../domain/materials';
import { savePurchase } from '../domain/purchases';
import { saveMeltDraft, validateMelt, type MeltDraft } from '../domain/melts';
import { addVariant, createModel, updateVariant, type ModelInput } from '../domain/catalog';
import { emptyDraft, validateBatch } from '../domain/production';
import { updatePiece, reservePiece } from '../domain/pieces';
import { createDraft, createSettlementInvoice, createShop, declareSale, signConsignment, addDays } from '../domain/consignments';
import { addPartnerItems, savePartner } from '../domain/stand';
import { createFair, packPieces, updateFair, validateFairReturn } from '../domain/fairs';
import { recordPosSale } from '../domain/pos';
import { saveClient } from '../domain/clients';
import { createOrder, toggleStep } from '../domain/orders';
import { depositFromQuote, issueDocument, netBalance, recordPayment, saveDraft, workshopOrDefault } from '../domain/invoices';
import { importStatement } from '../domain/bank';

/** Petite image PNG valide (1 × 1 px) : signature et photo de pièce d'identité factices. */
export const DEMO_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const DAY = 864e5;

/**
 * Photos de l'atelier fictif (`public/demo/*.webp`, CC0 : `public/demo/CREDITS.md`), chargées depuis l'app elle-même.
 * Hors navigateur (tests) ou hors ligne : pas de photo, le reste de la démonstration est identique.
 */
async function demoPhotos(store: LocalStore, names: string[]): Promise<string[]> {
  if (typeof document === 'undefined' || typeof fetch === 'undefined') return [];
  const ids: string[] = [];
  for (const n of names) {
    try {
      const r = await fetch(`/demo/${n}.webp`);
      if (r.ok) ids.push(await savePhoto(store, await r.blob(), `${n}.webp`));
    } catch {
      /* photo absente : on continue sans */
    }
  }
  return ids;
}

/* ------------------------------------------------------------------ horloge virtuelle */

function installClock(startMs: number) {
  const RealDate = Date;
  let t = startMs;
  class DemoDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(t++);
      else super(...(args as [string]));
    }
    static override now() {
      return t++;
    }
    static override [Symbol.hasInstance](x: unknown) {
      return x instanceof RealDate;
    }
  }
  globalThis.Date = DemoDate as unknown as DateConstructor;
  return {
    set: (ms: number) => {
      t = Math.max(t, ms);
    },
    restore: () => {
      globalThis.Date = RealDate;
    },
  };
}

/* ------------------------------------------------------------------ remplissage */

export async function seedDemo(store: LocalStore, opts?: { now?: Date }): Promise<void> {
  if (store.get('workshop', WORKSHOP_ID)?.onboardedAt) return;
  const nowMs = (opts?.now ?? new Date()).getTime();

  /** Instant local « il y a n jours, à h:m ». */
  const ts = (daysAgo: number, h = 10, m = 0) => {
    const d = new Date(nowMs - daysAgo * DAY);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  /** Jour civil local (AAAA-MM-JJ) ; négatif = dans le futur. */
  const day = (daysAgo: number) => {
    const d = new Date(ts(daysAgo, 12));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  if (useData.getState().store !== store) useData.setState({ store, deviceId: store.deviceId, accountId: useData.getState().accountId ?? 'demo', status: 'open' });

  const clock = installClock(ts(125, 9));
  const go = (daysAgo: number, h = 10, m = 0) => clock.set(ts(daysAgo, h, m));
  try {
    await fill(store, { go, day });
  } finally {
    clock.restore();
  }
}

async function fill(store: LocalStore, { go, day }: { go: (daysAgo: number, h?: number, m?: number) => void; day: (daysAgo: number) => string }) {
  // ---------------------------------------------------------------- atelier
  go(125, 9);
  await ensureDeviceSeries(store, store.deviceId);
  const prices = { au: 11_000, ag: 140 }; // cours saisis à la main (centimes / g de fin), valeurs d'exemple
  await saveWorkshop(store, {
    raisonSociale: 'Jeanne Exemple',
    ownerFirstName: 'Jeanne',
    nomCommercial: 'Atelier des Lices',
    statut: 'micro',
    vatRegime: 'franchise',
    address: { line1: '8 place des Lices', postalCode: '35000', city: 'Rennes' },
    email: 'bonjour@atelier-des-lices.exemple.fr',
    phone: '06 39 98 00 01',
    preciousMetals: true,
    hallmark: { letters: 'JE', symbol: 'Étoile' },
    pricing: DEFAULT_WORKSHOP.pricing,
    hiddenModules: [],
    activityStart: day(700),
    manualPrices: { au: { pricePerGramCents: prices.au, date: day(2) }, ag: { pricePerGramCents: prices.ag, date: day(2) } },
    invoicing: { paymentTermsDays: 30, footer: 'Atelier d’exemple — données fictives.' },
  });
  const pricing = store.get('workshop', WORKSHOP_ID)!.pricing;

  // ---------------------------------------------------------------- matières et stock initial
  go(120, 9);
  const agWire = await createMaterial({ kind: 'metal', name: 'Argent 925 ‰ — fil 1 mm', metal: 'ag', fineness: 925, form: 'wire', unit: 'mg', defaultUnitCostCents: 150, alertThreshold: 30_000 }, { qty: 150_000 });
  const agSheet = await createMaterial({ kind: 'metal', name: 'Argent 925 ‰ — plaque 0,8 mm', metal: 'ag', fineness: 925, form: 'sheet', unit: 'mg', defaultUnitCostCents: 160, alertThreshold: 20_000 }, { qty: 80_000 });
  const auWire = await createMaterial({ kind: 'metal', name: 'Or 750 ‰ jaune — fil 1 mm', metal: 'au', fineness: 750, form: 'wire', unit: 'mg', defaultUnitCostCents: 8_600 }, { qty: 12_000 });
  const brass = await createMaterial({ kind: 'metal', name: 'Laiton — fil 1,2 mm', metal: 'brass', form: 'wire', unit: 'mg', defaultUnitCostCents: 2 }, { qty: 200_000 });
  const clasp = await createMaterial({ kind: 'supply', name: 'Fermoirs mousqueton', unit: 'piece', defaultUnitCostCents: 120, alertThreshold: 10 }, { qty: 40 });
  const rings = await createMaterial({ kind: 'supply', name: 'Anneaux de jonction 4 mm', unit: 'piece', defaultUnitCostCents: 15, alertThreshold: 50 }, { qty: 200 });
  const chain = await createMaterial({ kind: 'supply', name: 'Chaîne forçat fine — au mètre', unit: 'cm', defaultUnitCostCents: 30, alertThreshold: 100 }, { qty: 2_000 });
  await createMaterial({ kind: 'packaging', name: 'Pochettes coton écru', unit: 'piece', defaultUnitCostCents: 60, alertThreshold: 20 }, { qty: 100 });
  await createMaterial({ kind: 'packaging', name: 'Écrins carton kraft', unit: 'piece', defaultUnitCostCents: 150, alertThreshold: 10 }, { qty: 50 });

  // ---------------------------------------------------------------- clientes
  go(118, 14);
  const client = async (c: Parameters<typeof saveClient>[2]) => (await saveClient(store, undefined, { kind: 'b2c', ...c })).id;
  const helene = await client({ firstName: 'Hélène', name: 'Garnier', email: 'helene.garnier@exemple.fr', phone: '06 39 98 00 11', address: { line1: '14 rue de Brest', postalCode: '35000', city: 'Rennes' }, ringSizes: ['52'] });
  const marion = await client({ firstName: 'Marion', name: 'Le Goff', email: 'marion.legoff@exemple.fr', address: { line1: '3 allée des Tilleuls', postalCode: '35510', city: 'Cesson-Sévigné' } });
  const ines = await client({ firstName: 'Inès', name: 'Morvan', email: 'ines.morvan@exemple.fr', phone: '06 39 98 00 13', ringSizes: ['53'], notes: 'Sensible au nickel : argent ou or uniquement.' });
  const lucie = await client({ firstName: 'Lucie', name: 'Prigent', email: 'lucie.prigent@exemple.fr', consentMarketing: true, birthday: '1991-05-14' });
  await client({ firstName: 'Aurélie', name: 'Chauvel', email: 'aurelie.chauvel@exemple.fr', ringSizes: ['55', '56'] });
  await client({ firstName: 'Sophie', name: 'Tanguy', email: 'sophie.tanguy@exemple.fr', consentMarketing: true });

  // ---------------------------------------------------------------- achat fournisseur
  go(110, 11);
  await savePurchase({
    kind: 'supplier',
    counterparty: { kind: 'supplier', name: 'Fournitures Exemple', email: 'commandes@fournitures.exemple.fr', address: { line1: '1 rue de l’Exemple', postalCode: '75003', city: 'Paris' } },
    lines: [
      { designation: 'Fil argent 925 — 1 mm', materialId: agWire, qty: 100_000, priceCents: 16_000 },
      { designation: 'Fermoirs mousqueton (lot de 20)', materialId: clasp, qty: 20, priceCents: 2_400 },
    ],
    payment: { method: 'transfer' },
    supplierRef: 'FE-2026-0815',
    at: new Date().toISOString(),
  });

  // ---------------------------------------------------------------- modèles
  go(105, 15);
  const model = async (input: ModelInput & { photos?: string[] }, variants: (Partial<Variant> & { label: string })[]) => {
    const { photos, ...rest } = input;
    const photoBlobIds = photos ? await demoPhotos(store, photos) : [];
    const id = await createModel(store, { published: true, ...rest, photoBlobIds });
    const unique = store.all('variants').find((v) => v.modelId === id)!;
    const ids: string[] = [];
    for (const [i, v] of variants.entries()) {
      const data = { priceMode: 'manual' as const, ...v };
      if (i === 0) {
        await updateVariant(store, unique.id, data);
        ids.push(unique.id);
      } else ids.push((await addVariant(store, id, data)).id);
    }
    return { id, v: ids };
  };
  const silver = { metal: 'ag' as const, fineness: 925 };
  const gold = { metal: 'au' as const, fineness: 750 };
  const vermeil = { ...silver, finish: 'vermeil' };
  const tl = await model(
    { name: 'Triple lien', collection: 'Liens', category: 'bracelet', refPrefix: 'TL', photos: ['triple-lien-1'], description: 'Trois joncs fins en argent vermeil, à porter ensemble ou seuls. Fil martelé et poli à la main.', bom: [{ materialId: agWire, qty: 6_000 }, { materialId: clasp, qty: 1 }, { materialId: rings, qty: 3 }], laborMinutes: 45 },
    [
      { label: 'Vermeil — 16 cm', size: '16 cm', ...vermeil, refWeightMg: 5_800, pricePublicCents: 8_900, priceProCents: 7_100 },
      { label: 'Vermeil — 18 cm', size: '18 cm', ...vermeil, refWeightMg: 6_400, pricePublicCents: 9_500, priceProCents: 7_600 },
    ],
  );
  const mai = await model(
    { name: 'Maillon', collection: 'Liens', category: 'collier', refPrefix: 'MAI', photos: ['maillon-1', 'maillon-2'], description: 'Un anneau forgé, soudé et poli, glissé sur une chaîne forçat fine en argent vermeil.', bom: [{ materialId: agWire, qty: 9_000 }, { materialId: chain, qty: 45 }, { materialId: clasp, qty: 1 }, { materialId: rings, qty: 2 }], laborMinutes: 60 },
    [
      { label: 'Vermeil — 42 cm', size: '42 cm', ...vermeil, refWeightMg: 9_200, pricePublicCents: 11_900, priceProCents: 9_500 },
      { label: 'Vermeil — 45 cm', size: '45 cm', ...vermeil, refWeightMg: 9_600, pricePublicCents: 12_500, priceProCents: 10_000 },
    ],
  );
  const lor = await model(
    { name: 'Lien d’or', collection: 'Liens', category: 'bague', refPrefix: 'LOR', photos: ['lien-d-or-1', 'lien-d-or-2'], description: 'Jonc à trois sillons en or jaune 750 recyclé, issu de la fonte de vieux bijoux.', bom: [], laborMinutes: 90 },
    ['52', '54', '56'].map((t) => ({ label: `Or jaune — T${t}`, size: t, ...gold, refWeightMg: 2_900, pricePublicCents: 39_000, priceProCents: 31_200 })),
  );
  const ecu = await model(
    { name: 'Écume', collection: 'Marées', category: 'boucles', refPrefix: 'ECU', photos: ['ecume-1'], description: 'Petites créoles ouvertes, forgées dans la plaque puis dorées. Légères, à porter tous les jours.', bom: [{ materialId: agSheet, qty: 3_200 }, { materialId: rings, qty: 2 }], laborMinutes: 40 },
    [
      { label: 'Vermeil poli', ...silver, finish: 'vermeil poli', refWeightMg: 3_100, pricePublicCents: 6_500, priceProCents: 5_200 },
      { label: 'Vermeil brossé', ...silver, finish: 'vermeil brossé', refWeightMg: 3_100, pricePublicCents: 6_500, priceProCents: 5_200 },
    ],
  );
  const ldm = await model(
    { name: 'Envol', collection: 'Ciel', category: 'pendentif', refPrefix: 'ENV', photos: ['envol-1', 'envol-2'], description: 'Une hirondelle découpée à la scie dans le laiton, sur chaîne fine dorée.', bom: [{ materialId: brass, qty: 4_000 }, { materialId: chain, qty: 42 }, { materialId: clasp, qty: 1 }], laborMinutes: 35 },
    [{ label: 'Laiton doré', metal: 'brass', finish: 'doré', refWeightMg: 4_100, pricePublicCents: 4_900, priceProCents: 3_900 }],
  );
  // Modèles fantaisie et argent ajoutés pour un catalogue de dépôt bien garni (docs/15_CATALOGUE_DEPOT.md §10).
  const brassChain = (cm: number) => [{ materialId: brass, qty: 1_500 }, { materialId: chain, qty: cm }, { materialId: clasp, qty: 1 }];
  const lune = await model(
    { name: 'Lune', collection: 'Ciel', category: 'bracelet', refPrefix: 'LUN', photos: ['lune-1', 'lune-2'], description: 'Un croissant de lune sur chaîne gourmette fine, fermoir mousqueton et chaînette d’ajustement.', bom: brassChain(20), laborMinutes: 25 },
    [
      { label: 'Laiton doré — 16 cm', size: '16 cm', metal: 'brass', finish: 'doré', refWeightMg: 2_400, pricePublicCents: 3_900, priceProCents: 3_100 },
      { label: 'Laiton doré — 18 cm', size: '18 cm', metal: 'brass', finish: 'doré', refWeightMg: 2_600, pricePublicCents: 3_900, priceProCents: 3_100 },
    ],
  );
  const etoile = await model(
    { name: 'Étoile', collection: 'Ciel', category: 'bracelet', refPrefix: 'ETO', photos: ['etoile-1', 'etoile-2'], description: 'Une étoile à cinq branches, découpée et polie, sur chaîne fine. Se porte seule ou avec Lune.', bom: brassChain(20), laborMinutes: 25 },
    [{ label: 'Laiton doré — ajustable', size: '15-19 cm', metal: 'brass', finish: 'doré', refWeightMg: 2_300, pricePublicCents: 3_900, priceProCents: 3_100 }],
  );
  const lagon = await model(
    { name: 'Lagon', collection: 'Marées', category: 'collier', refPrefix: 'LAG', photos: ['lagon-1', 'lagon-2'], description: 'Double rang : perles de turquoise sur chaîne fine, et petites médailles martelées. Les deux rangs se portent ensemble.', bom: brassChain(90), laborMinutes: 70 },
    [
      { label: 'Laiton doré — 40/45 cm', size: '40/45 cm', metal: 'brass', finish: 'doré, turquoise', refWeightMg: 6_800, pricePublicCents: 7_900, priceProCents: 6_300 },
      { label: 'Laiton doré — 45/50 cm', size: '45/50 cm', metal: 'brass', finish: 'doré, turquoise', refWeightMg: 7_200, pricePublicCents: 8_400, priceProCents: 6_700 },
    ],
  );
  const coeur = await model(
    { name: 'Cœur ouvert', collection: 'Liens', category: 'collier', refPrefix: 'COE', photos: ['coeur-1'], description: 'Un cœur ajouré découpé dans la plaque d’argent 925, poli miroir, sur chaîne forçat.', bom: [{ materialId: agSheet, qty: 2_400 }, { materialId: chain, qty: 45 }, { materialId: clasp, qty: 1 }], laborMinutes: 50 },
    [{ label: 'Argent poli — 45 cm', size: '45 cm', ...silver, finish: 'poli miroir', refWeightMg: 4_900, pricePublicCents: 8_900, priceProCents: 7_100 }],
  );
  const dentelle = await model(
    { name: 'Dentelle', collection: 'Petits riens', category: 'collier', refPrefix: 'DEN', photos: ['dentelle-blanc', 'dentelle-noir'], description: 'Ras-de-cou en dentelle de Calais, fermoir et chaînette d’ajustement en laiton doré.', bom: [{ materialId: chain, qty: 5 }, { materialId: clasp, qty: 1 }], laborMinutes: 20 },
    [
      { label: 'Dentelle blanche', finish: 'blanc', metal: 'brass', size: '30-35 cm', refWeightMg: 3_000, pricePublicCents: 3_200, priceProCents: 2_500 },
      { label: 'Dentelle noire', finish: 'noir', metal: 'brass', size: '30-35 cm', refWeightMg: 3_000, pricePublicCents: 3_200, priceProCents: 2_500 },
    ],
  );
  const eclat = await model(
    { name: 'Éclat', collection: 'Liens', category: 'bague', refPrefix: 'ECL', photos: ['eclat-1'], description: 'Demi-alliance en or jaune 750, sertie de petits oxydes blancs. Pièce faite à la commande dans d’autres tailles.', bom: [], laborMinutes: 180 },
    ['52', '54'].map((t) => ({ label: `Or jaune — T${t}`, size: t, ...gold, finish: 'serti', refWeightMg: 2_600, pricePublicCents: 54_000, priceProCents: 43_200 })),
  );

  // La nomenclature de « Lien d'or » vise l'or : corrigée après la fonte (matière « lingot »).

  // ---------------------------------------------------------------- achat à un particulier
  go(95, 16, 30);
  const idPhotoBlobId = await saveDataUrl(store, DEMO_PNG, 'piece-identite-exemple.png');
  const purchaseId = await savePurchase({
    kind: 'individual',
    counterparty: {
      kind: 'individual',
      firstName: 'Odile',
      name: 'Bertho',
      address: { line1: '12 rue des Tanneurs', postalCode: '35000', city: 'Rennes' },
      idDocument: { type: 'cni', number: 'X4R2T7Q9P', issuedAt: '2019-06-03' },
      idPhotoBlobId,
      phone: '06 39 98 00 21',
    },
    lines: [
      { designation: 'Bague et chaîne cassée, or jaune', metal: 'au', fineness: 750, weightMg: 8_600, priceCents: 49_600, hallmarks: 'Tête d’aigle' },
      { designation: 'Alliance, or jaune', metal: 'au', fineness: 750, weightMg: 3_200, priceCents: 18_400, hallmarks: 'Tête d’aigle' },
    ],
    payment: { method: 'transfer' },
    signatureDataUrl: DEMO_PNG,
    note: 'Vieux bijoux de famille, destinés à la fonte.',
    at: new Date().toISOString(),
  });
  const scrapId = store.get('purchases', purchaseId)!.lines[0]!.materialId;

  // ---------------------------------------------------------------- lots de fabrication
  const lot = async (modelId: string, lines: { variantId: string; qty: number }[], materials: { materialId: string; qty: number; costPerUnitCents: number }[], laborMinutes: number, note?: string) => {
    const { pieceIds } = await validateBatch(store, { ...emptyDraft(modelId), lines, materials, laborMinutes, note }, { pricing, prices });
    // Poids réel pesé (pièces en métal précieux) : utile au livre de police à la sortie.
    const variants = new Map(store.all('variants').map((v) => [v.id, v]));
    for (const [i, id] of pieceIds.entries()) {
      const p = store.get('pieces', id)!;
      const ref = variants.get(p.variantId ?? '')?.refWeightMg;
      if (ref && p.metal && p.metal !== 'brass') await updatePiece(store, id, { realWeightMg: ref + ((i * 37) % 120) - 60 });
    }
    return pieceIds;
  };

  go(90, 17);
  const TL = await lot(tl.id, [{ variantId: tl.v[0]!, qty: 4 }, { variantId: tl.v[1]!, qty: 3 }], [
    { materialId: agWire, qty: 42_000, costPerUnitCents: 150 },
    { materialId: clasp, qty: 7, costPerUnitCents: 120 },
    { materialId: rings, qty: 21, costPerUnitCents: 15 },
  ], 300);

  go(85, 12);
  await store.insert('expenses', { date: day(85), supplier: 'Outillage Exemple', label: 'Limes aiguilles et lames de scie', category: 'outillage', amountCents: 3_850, method: 'card' });

  // ---------------------------------------------------------------- fonte des vieux bijoux
  go(80, 15);
  const melt: MeltDraft = {
    at: new Date().toISOString(),
    inputs: [{ materialId: scrapId, metal: 'au', fineness: 750, weightMg: 11_800 }],
    output: { materialId: '', metal: 'au', fineness: 750, weightMg: 11_520 },
    note: 'Fonte des vieux bijoux rachetés (achat à un particulier).',
  };
  const meltId = await saveMeltDraft(melt);
  await validateMelt(meltId, melt);
  const ingot = store.get('meltBatches', meltId)!.output!.materialId;
  const lorModel = store.get('models', lor.id) as Model;
  await store.update('models', lorModel.id, { bom: [{ materialId: ingot, qty: 2_900 }] });

  go(75, 17);
  const ECU = await lot(ecu.id, [{ variantId: ecu.v[0]!, qty: 4 }, { variantId: ecu.v[1]!, qty: 3 }], [
    { materialId: agSheet, qty: 23_000, costPerUnitCents: 160 },
    { materialId: rings, qty: 14, costPerUnitCents: 15 },
  ], 260);

  // ---------------------------------------------------------------- facture impayée (prestations)
  go(70, 11);
  const repair = await saveDraft(store, undefined, {
    kind: 'invoice',
    clientId: marion,
    lines: [
      { label: 'Mise à taille d’une bague en argent (52 → 55)', nature: 'service', qty: 1, unitPriceCents: 3_500 },
      { label: 'Ressoudure et polissage d’une chaîne', nature: 'service', qty: 1, unitPriceCents: 2_500 },
    ],
  });
  await issueDocument(store, repair.id, {}, new Date());

  go(65, 10);
  await store.insert('expenses', { date: day(65), supplier: 'Imprimerie Exemple', label: 'Étiquettes et cartes de garantie', category: 'emballage', amountCents: 2_490, method: 'card' });

  go(62, 9);
  const pastFair = await createFair(store, { name: 'Marché de créateurs des Lices', place: 'Place des Lices, Rennes', startDate: day(40), endDate: day(39) });
  await updateFair(store, pastFair, { fees: [{ label: 'Emplacement', amountCents: 6_000 }] });

  go(60, 17);
  const MAI = await lot(mai.id, [{ variantId: mai.v[0]!, qty: 2 }, { variantId: mai.v[1]!, qty: 2 }], [
    { materialId: agWire, qty: 37_000, costPerUnitCents: 150 },
    { materialId: chain, qty: 180, costPerUnitCents: 30 },
    { materialId: clasp, qty: 4, costPerUnitCents: 120 },
    { materialId: rings, qty: 8, costPerUnitCents: 15 },
  ], 230);

  go(55, 17);
  const LOR = await lot(lor.id, lor.v.map((variantId) => ({ variantId, qty: 1 })), [{ materialId: ingot, qty: 8_700, costPerUnitCents: Math.round((prices.au * 750) / 1000) }], 270, 'Or recyclé issu de la fonte des vieux bijoux.');
  for (const id of LOR) await updatePiece(store, id, { recycled: true });

  go(52, 17);
  const LDM = await lot(ldm.id, [{ variantId: ldm.v[0]!, qty: 5 }], [
    { materialId: brass, qty: 21_000, costPerUnitCents: 2 },
    { materialId: chain, qty: 210, costPerUnitCents: 30 },
    { materialId: clasp, qty: 5, costPerUnitCents: 120 },
  ], 175);

  // ---------------------------------------------------------------- dépôt en boutique
  go(50, 10);
  const shopRec = await createShop(store, { name: 'La Boutique du Quai', email: 'boutique-du-quai@exemple.fr', terms: { mode: 'commission', ratePct: 35 }, defaultDays: 90 });
  const shop = shopRec.id;
  await saveClient(store, shop, { name: 'La Boutique du Quai', phone: '06 39 98 00 31', address: { line1: '5 quai Saint-Louis', postalCode: '35400', city: 'Saint-Malo' } });
  const depId = await createDraft(store, {
    shopId: shop,
    startDate: day(50),
    dueDate: addDays(day(50), 90),
    terms: { mode: 'commission', ratePct: 35 },
    pieceIds: [TL[0]!, TL[4]!, ECU[0]!, ECU[4]!, MAI[0]!, LDM[0]!],
  });
  go(50, 11);
  const shopSig = await saveDataUrl(store, DEMO_PNG, 'signature-depot.png');
  await signConsignment(store, depId, { blobId: shopSig, by: 'Claire Exemple' });

  // ---------------------------------------------------------------- lots des modèles du catalogue
  go(48, 17);
  const brassLot = (n: number, cm: number) => [
    { materialId: brass, qty: 1_500 * n, costPerUnitCents: 2 },
    { materialId: chain, qty: cm * n, costPerUnitCents: 30 },
    { materialId: clasp, qty: n, costPerUnitCents: 120 },
  ];
  const LUN = await lot(lune.id, [{ variantId: lune.v[0]!, qty: 3 }, { variantId: lune.v[1]!, qty: 2 }], brassLot(5, 20), 125);
  const ETO = await lot(etoile.id, [{ variantId: etoile.v[0]!, qty: 4 }], brassLot(4, 20), 100);
  go(47, 17);
  const LAG = await lot(lagon.id, [{ variantId: lagon.v[0]!, qty: 2 }, { variantId: lagon.v[1]!, qty: 1 }], brassLot(3, 90), 210);
  const COE = await lot(coeur.id, [{ variantId: coeur.v[0]!, qty: 3 }], [
    { materialId: agSheet, qty: 7_200, costPerUnitCents: 160 },
    { materialId: chain, qty: 135, costPerUnitCents: 30 },
    { materialId: clasp, qty: 3, costPerUnitCents: 120 },
  ], 150);
  go(46, 17);
  const DEN = await lot(dentelle.id, [{ variantId: dentelle.v[0]!, qty: 3 }, { variantId: dentelle.v[1]!, qty: 3 }], [
    { materialId: chain, qty: 30, costPerUnitCents: 30 },
    { materialId: clasp, qty: 6, costPerUnitCents: 120 },
  ], 120);
  // Pièce par pièce : la dentelle noire a sa propre photo.
  const blackLace = store.get('models', dentelle.id)!.photoBlobIds[1];
  if (blackLace) for (const id of DEN.slice(3)) await updatePiece(store, id, { photoBlobIds: [blackLace] });
  const ECL = await lot(eclat.id, eclat.v.map((variantId) => ({ variantId, qty: 1 })), [{ materialId: auWire, qty: 5_200, costPerUnitCents: Math.round((prices.au * 750) / 1000) }], 360);

  // Deuxième boutique : dépôt récent et bien garni (catalogue de démonstration).
  go(21, 10);
  const shop2Rec = await createShop(store, { name: 'Maison Garance', email: 'bonjour@maison-garance.exemple.fr', terms: { mode: 'commission', ratePct: 30 }, defaultDays: 120 });
  await saveClient(store, shop2Rec.id, { name: 'Maison Garance', phone: '06 39 98 00 41', address: { line1: '12 rue Levavasseur', postalCode: '35800', city: 'Dinard' } });
  const dep2Id = await createDraft(store, {
    shopId: shop2Rec.id,
    startDate: day(21),
    dueDate: addDays(day(21), 120),
    terms: { mode: 'commission', ratePct: 30 },
    pieceIds: [TL[3]!, TL[6]!, MAI[2]!, ECU[3]!, LDM[4]!, LOR[2]!, LUN[0]!, LUN[1]!, LUN[3]!, ETO[0]!, ETO[1]!, LAG[0]!, LAG[2]!, COE[0]!, COE[1]!, DEN[0]!, DEN[1]!, DEN[3]!, DEN[4]!, ECL[0]!],
  });
  go(21, 11);
  const shop2Sig = await saveDataUrl(store, DEMO_PNG, 'signature-depot-garance.png');
  await signConsignment(store, dep2Id, { blobId: shop2Sig, by: 'Garance Exemple' });

  // ---------------------------------------------------------------- salon passé
  go(41, 18);
  const packedPast = [TL[1]!, TL[5]!, ECU[1]!, ECU[5]!, MAI[1]!, LDM[1]!, LDM[2]!];
  await packPieces(store, pastFair, packedPast);
  await store.insert('expenses', { date: day(41), supplier: 'Comité des fêtes Exemple', label: 'Emplacement — marché de créateurs', category: 'salons', amountCents: 6_000, method: 'transfer', fairId: pastFair });

  const price = (id: string) => store.get('pieces', id)!.pricePublicCents;
  const sell = async (lines: string[], method: PaymentMethod, discountCents = 0, fairId?: string) =>
    recordPosSale(store, { fairId, lines: lines.map((pieceId) => ({ pieceId, priceCents: price(pieceId) })), discountCents, method });
  go(40, 11, 20);
  await sell([ECU[1]!], 'card', 0, pastFair);
  go(40, 15, 45);
  await sell([TL[1]!, LDM[1]!], 'cash', 500, pastFair);
  go(39, 16, 10);
  await sell([LDM[2]!], 'card', 0, pastFair);
  go(37, 10);
  await validateFairReturn(store, pastFair, { returned: [TL[5]!, ECU[5]!, MAI[1]!], missing: [] });

  // ---------------------------------------------------------------- facture payée (pièce vendue)
  go(35, 14);
  const lorPiece = store.get('pieces', LOR[0]!)!;
  const sale = await saveDraft(store, undefined, {
    kind: 'invoice',
    clientId: helene,
    lines: [{ label: lorPiece.label, nature: 'sale', qty: 1, unitPriceCents: lorPiece.pricePublicCents, pieceId: lorPiece.id, fineness: 750, ...(lorPiece.realWeightMg ? { weightMg: lorPiece.realWeightMg } : {}) }],
  });
  await issueDocument(store, sale.id, {}, new Date());
  go(33, 10);
  await recordPayment(store, sale.id, { at: day(33), amountCents: lorPiece.pricePublicCents, method: 'card' });

  // ---------------------------------------------------------------- commande sur-mesure
  go(30, 15);
  const order = await createOrder(store, { clientId: ines, type: 'custom', title: 'Bague de fiançailles or jaune 750 et pierre de lune', dueDate: day(-25), notes: 'Tour de doigt 53. Cabochon 6 mm, monture fine et ajourée.' });
  const step = async (i: number) => toggleStep(store, store.get('orders', order.id)!, i);
  await step(0);

  // Relevé de la boutique : deux ventes déclarées.
  go(29, 18);
  await declareSale(store, depId, TL[0]!, day(32));
  await declareSale(store, depId, ECU[4]!, day(30));
  go(27, 10);
  const settlement = await createSettlementInvoice(store, depId);
  await issueDocument(store, settlement, {}, new Date());

  go(24, 11);
  await step(1);
  go(22, 17);
  const quote = await saveDraft(store, undefined, {
    kind: 'quote',
    clientId: ines,
    orderId: order.id,
    lines: [
      { label: 'Bague sur-mesure or jaune 750, pierre de lune cabochon 6 mm', nature: 'sale', qty: 1, unitPriceCents: 68_000 },
      { label: 'Dessin et maquette en cire', nature: 'service', qty: 1, unitPriceCents: 6_000 },
    ],
  });
  await issueDocument(store, quote.id, {}, new Date());

  go(20, 12);
  await step(2);
  go(20, 16);
  await sell([ECU[2]!], 'card');

  go(19, 10);
  const deposit = await depositFromQuote(store, quote.id, 30);
  await issueDocument(store, deposit.id, {}, new Date());
  go(18, 9);
  const depositRec = store.get('invoices', deposit.id)!;
  await recordPayment(store, deposit.id, { at: day(18), amountCents: depositRec.lines.reduce((s, l) => s + l.qty * l.unitPriceCents, 0), method: 'transfer' });
  await step(3);

  go(15, 9);
  await store.insert('expenses', { date: day(15), supplier: 'Banque Exemple', label: 'Frais de tenue de compte (trimestre)', category: 'banque', amountCents: 900, method: 'other' });

  // ---------------------------------------------------------------- salon à venir
  go(10, 20);
  const nextFair = await createFair(store, { name: 'Salon des métiers d’art', place: 'Rennes', startDate: day(-18), endDate: day(-19) });
  await updateFair(store, nextFair, { fees: [{ label: 'Stand 6 m²', amountCents: 18_000 }], notes: 'Prévoir présentoirs, nappe écrue et terminal de paiement.' });
  // Stand partagé avec une créatrice voisine (docs/14_STAND_PARTAGE.md) : ses ventes passeront par la caisse de l'atelier.
  const neighbour = await savePartner(store, nextFair, { name: 'Atelier Corail', email: 'corail@exemple.fr', cardFeeBp: 175 });
  await addPartnerItems(store, nextFair, neighbour, [{ label: 'Boucles émaillées', priceCents: 4_500, qty: 3 }, { label: 'Pendentif grès', priceCents: 3_800, qty: 2 }]);
  go(2, 18);
  await packPieces(store, nextFair, [TL[2]!, TL[5]!, ECU[6]!, LDM[3]!, LOR[1]!, LUN[2]!, ETO[2]!, COE[2]!]);
  await reservePiece(store, MAI[3]!, { clientId: lucie, note: 'Cadeau d’anniversaire, à retirer à l’atelier.' });

  // Ventes déclarées récemment par la boutique (affichées dans Ma journée).
  go(6, 15);
  await declareSale(store, dep2Id, LUN[1]!, day(6), 'portal');
  go(4, 17);
  await declareSale(store, depId, MAI[0]!, day(4), 'portal');
  go(1, 12);
  await declareSale(store, depId, ECU[0]!, day(1), 'portal');

  // ---------------------------------------------------------------- relevé bancaire importé (Ma compta › Relevé)
  go(1, 9);
  const settled = store.get('invoices', settlement)!;
  const due = netBalance(settled, store.all('invoices'), workshopOrDefault(store));
  await importStatement(store, [
    { date: day(31), label: 'SUMUP PAYOUT VENTES CARTE', amountCents: lorPiece.pricePublicCents },
    ...(due > 0 ? [{ date: day(12), label: `VIR SEPA RECU ${(settled.clientSnapshot?.name ?? 'BOUTIQUE').toUpperCase()} REGLEMENT DEPOT`, amountCents: due }] : []),
    { date: day(15), label: 'FRAIS TENUE DE COMPTE', amountCents: -900 },
    { date: day(9), label: 'CB LA POSTE COLISSIMO 0412', amountCents: -1_260 },
    { date: day(8), label: 'PRLV SEPA URSSAF COTISATIONS', amountCents: -8_600 },
    { date: day(5), label: 'RETRAIT DAB RENNES', amountCents: -4_000 },
    { date: day(3), label: 'CB CAFE DU MARCHE', amountCents: -420 },
  ]);

  // ---------------------------------------------------------------- fin
  go(1, 18);
  await saveWorkshop(store, { onboardedAt: store.get('workshop', WORKSHOP_ID)!.createdAt, demoVersion: DEMO_VERSION });
}
