import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalStore, type Model, type Variant } from '@orfesync/db-local';
import { checkShowcase, slugify } from '@orfesync/db-server/showcase';
import { autoMap, prepareTable, readCsv, toGrid, type ImportTable } from '@orfesync/import';
import { materialStock } from '@orfesync/stock';
import { buildContext, checkAgainstStore, commitImport, eshopExportRows, existingKeys, exportContext, exportRecords, modelPhotoUrls, undoImport } from '@/lib/domain/import';
import { sizedImageUrl } from '@/lib/domain/import-photos';
import { pieceStates } from '@/lib/domain/pieces';
import { eshopModels, markSent, setOnline } from '@/lib/domain/eshop';
import { buildShowcasePayload, changedShowcaseModels, showcaseModelPrint, showcaseModelPrints } from '@/lib/domain/showcase';

const base = { createdAt: '', updatedAt: '', hlc: '', deviceId: 'd' };

const csv = (text: string) => readCsv(text, 'test')!;
const prep = (store: LocalStore, entity: ImportTable, text: string) => {
  const t = csv(text);
  return prepareTable(t, entity, autoMap(t, entity), buildContext(store), existingKeys(store, entity));
};

describe('import puis annulation', () => {
  it('catalogue : images de la boutique → photos du modèle, annulées avec l’import', async () => {
    const store = await LocalStore.open('test-import-photo', 'd1');
    const old = await store.insert('models', { name: 'Jonc', category: 'bracelet', photoBlobIds: [], published: false, bom: [], laborMinutes: 0 });
    const withPhoto = await store.insert('models', { name: 'Galet', category: 'bague', photoBlobIds: ['x'], published: false, bom: [], laborMinutes: 0 });
    const p = prep(store, 'catalog', 'Modèle;Déclinaison;Prix;Hosted Image URLs\nLune;S;69;https://cdn.example/lune.jpg https://cdn.example/lune2.jpg\nLune;M;69;\nJonc;U;45;https://cdn.example/jonc.jpg\nGalet;U;75;https://cdn.example/galet.jpg\nSans;U;10;');
    const urls = modelPhotoUrls(store, p);
    // Modèle existant avec photo : rien ; « Sans » : pas d'image
    expect([...urls]).toEqual([['lune', ['https://cdn.example/lune.jpg', 'https://cdn.example/lune2.jpg']], ['jonc', ['https://cdn.example/jonc.jpg']]]);
    const lune = await store.insert('blobs', { mime: 'image/jpeg', size: 1, data: 'data:,' });
    const jonc = await store.insert('blobs', { mime: 'image/jpeg', size: 1, data: 'data:,' });
    const lune2 = await store.insert('blobs', { mime: 'image/jpeg', size: 1, data: 'data:,' });
    const orphan = await store.insert('blobs', { mime: 'image/jpeg', size: 1, data: 'data:,' });
    const r = await commitImport(store, p, { duplicates: 'skip', source: 'photos.csv', photos: new Map([['lune', [lune.id, lune2.id]], ['jonc', [jonc.id]], ['inconnu', [orphan.id]]]) });
    expect(r.photos).toBe(3);
    expect(store.all('models').find((m) => m.name === 'Lune')!.photoBlobIds).toEqual([lune.id, lune2.id]);
    expect(store.get('models', old.id)!.photoBlobIds).toEqual([jonc.id]);
    expect(store.get('models', withPhoto.id)!.photoBlobIds).toEqual(['x']);
    expect(store.get('blobs', orphan.id)).toBeUndefined();
    const batch = store.all('importBatches').find((b) => b.source === 'photos.csv')!;
    await undoImport(store, batch.id);
    // Le modèle créé part avec sa photo ; la photo posée sur « Jonc » (modèle d'avant l'import) reste
    expect(store.get('blobs', lune.id)).toBeUndefined();
    expect(store.get('blobs', lune2.id)).toBeUndefined();
    expect(store.get('blobs', jonc.id)).toBeTruthy();
    expect(sizedImageUrl('https://images.squarespace-cdn.com/a/b.jpg')).toBe('https://images.squarespace-cdn.com/a/b.jpg?format=1500w');
    expect(sizedImageUrl('https://cdn.shopify.com/s/files/a.jpg?v=1')).toBe('https://cdn.shopify.com/s/files/a.jpg?v=1&width=1500');
    expect(sizedImageUrl('https://example.fr/a.jpg')).toBe('https://example.fr/a.jpg');
  });

  it('catalogue : modèles et déclinaisons, doublons ignorés ou complétés, annulation', async () => {
    const store = await LocalStore.open('test-import', 'd1');
    const p = prep(store, 'catalog', 'Modèle;Déclinaison;Métal;Titre;Prix\n;x;;;\nTriple lien;S;Argent;925;69\nTriple lien;M;Argent;925;72\nTriple lien;M;Argent;925;72');
    const r = await commitImport(store, p, { duplicates: 'skip', source: 'test.csv' });
    expect(r).toMatchObject({ created: 2, models: 1, skipped: 1, invalid: 1 });
    expect(store.all('models')).toHaveLength(1);
    expect(store.all('variants').map((v) => v.priceProCents)).toEqual([3450, 3600]);
    // Réimport du même fichier : tout est déjà là ; « compléter » remplit les champs vides
    const again = prep(store, 'catalog', 'Modèle;Déclinaison;Référence\nTriple lien;S;TL-S');
    expect(again.rows[0]!.duplicateOf).toBeTruthy();
    expect(await commitImport(store, again, { duplicates: 'fill', source: 'bis.csv' })).toMatchObject({ created: 0, updated: 1 });
    expect(store.all('variants').find((v) => v.label === 'S')!.sku).toBe('TL-S');
    const batch = store.all('importBatches').find((b) => b.source === 'test.csv')!;
    const v = store.all('variants').find((x) => x.label === 'M')!;
    await store.update('variants', v.id, { label: 'M (modifiée)' });
    // La déclinaison S a été complétée depuis (hlc changé) : gardée, comme M ; le modèle reste donc aussi
    expect(await undoImport(store, batch.id)).toEqual({ removed: 0, kept: 3 });
    expect(await undoImport(store, batch.id)).toEqual({ removed: 0, kept: 0 });
  });

  it('clients : doublon par e-mail', async () => {
    const store = await LocalStore.open('test-import-clients', 'd1');
    const r = await commitImport(store, prep(store, 'clients', 'Nom;Email\nMartin;m@exemple.fr\nMartin bis;m@exemple.fr'), { duplicates: 'skip', source: 'c.csv' });
    expect(r).toMatchObject({ created: 1, skipped: 1 });
    const batch = store.all('importBatches')[0]!;
    expect(await undoImport(store, batch.id)).toEqual({ removed: 1, kept: 0 });
    expect(store.all('clients').filter((c) => !c.deletedAt)).toHaveLength(0);
  });

  it('matières et pièces : le stock de départ est un mouvement d’inventaire, annulé par contre-mouvement', async () => {
    const store = await LocalStore.open('test-import-stock', 'd1');
    await commitImport(store, prep(store, 'materials', 'Nom;Métal;Titre;Stock\nFil argent;Argent;925;42,5\nFermoirs;;;120\nÉcrins;;;'), { duplicates: 'skip', source: 'm.csv' });
    const fil = store.all('materials').find((m) => m.name === 'Fil argent')!;
    expect(materialStock(store.all('movements'), fil.id).qty).toBe(42500);
    expect(store.all('movements')).toHaveLength(2);
    expect(store.all('movements').every((m) => m.nature === 'adjustment' && m.docType === 'inventory')).toBe(true);

    await commitImport(store, prep(store, 'pieces', 'Désignation;Référence;Métal;Titre;Prix;Quantité\nBague Galet;GAL-01;Argent;925;85;1\nPuces étoile;;Laiton;;25;12\nBague Galet;gal-01;Argent;925;85;1'), { duplicates: 'skip', source: 'p.csv' });
    const pieces = store.all('pieces');
    expect(pieces).toHaveLength(2);
    expect(pieces.find((p) => p.label === 'Puces étoile')).toMatchObject({ seriesQty: 12, ref: expect.stringMatching(/^PE-/) });
    const states = pieceStates(store.all('movements'), pieces, store.all('locations'));
    expect([...states.values()].every((s) => s.status === 'workshop')).toBe(true);

    const batch = store.all('importBatches').find((b) => b.source === 'm.csv')!;
    expect(await undoImport(store, batch.id)).toEqual({ removed: 3, kept: 0 });
    expect(materialStock(store.all('movements'), fil.id).qty).toBe(0);
    // Journal immuable : rien n'est effacé, deux contre-mouvements s'ajoutent
    expect(store.all('movements').filter((m) => m.reverses)).toHaveLength(2);
  });

  it('export : grille Excel des pièces avec statut et emplacement', async () => {
    const store = await LocalStore.open('test-import-stock', 'd1');
    const g = toGrid('pieces', exportRecords(store, 'pieces'), exportContext(store));
    expect(g.headers).toContain('Statut');
    expect(g.rows[0]).toEqual(expect.arrayContaining(['À l’atelier', 'Atelier']));
    expect(toGrid('materials', exportRecords(store, 'materials'), exportContext(store)).headers).toContain('Stock actuel');
  });
});

describe('vitrine', () => {
  const models: Model[] = [
    { ...base, id: 'm1', name: 'Triple lien', collection: 'Liens', category: 'bracelet', photoBlobIds: ['b1'], published: true, bom: [], laborMinutes: 30 },
    { ...base, id: 'm2', name: 'Secret', category: 'bague', photoBlobIds: [], published: false, bom: [], laborMinutes: 0 },
  ];
  const variants: Variant[] = [
    { ...base, id: 'v1', modelId: 'm1', label: 'S', metal: 'ag', fineness: 925, pricePublicCents: 6900, priceProCents: 3450, priceMode: 'manual' },
    { ...base, id: 'v2', modelId: 'm1', label: 'Or', metal: 'au', fineness: 750, pricePublicCents: 42000, priceProCents: 21000, priceMode: 'manual' },
  ];
  it('ne publie que les modèles choisis, sans prix pro ni adresse', () => {
    const p = buildShowcasePayload({ nomCommercial: 'Atelier des Lices', raisonSociale: 'Jeanne Exemple', address: { line1: '3 rue X', city: 'Rennes' } }, { models, variants, outlets: [{ kind: 'shop', name: 'La Boutique' }] }, { modelIds: ['m1'], showPrices: true, customRequests: true, photos: { b1: 'data:image/jpeg;base64,xx' } }, new Date('2026-12-09T10:00:00Z'));
    expect(p.name).toBe('Atelier des Lices');
    expect(p.city).toBe('Rennes');
    expect(p.collections).toEqual([{ name: 'Liens', models: [{ id: 'm1', name: 'Triple lien', category: 'Bracelet', photo: 'data:image/jpeg;base64,xx', priceFromCents: 6900, materials: expect.stringContaining('Argent') }] }]);
    const json = JSON.stringify(p);
    expect(json).not.toContain('3450');
    expect(json).not.toContain('rue X');
    expect(json).not.toContain('Secret');
    expect(checkShowcase(p)).toEqual([]);
  });
  it('masque les prix si demandé', () => {
    const p = buildShowcasePayload({ raisonSociale: 'A', address: {} }, { models, variants, outlets: [] }, { modelIds: ['m1'], showPrices: false, customRequests: false });
    expect(p.collections[0]!.models[0]!.priceFromCents).toBeUndefined();
    expect(p.collections[0]!.name).toBe('Liens');
  });
  it('empreinte : seuls les changements visibles comptent', () => {
    const m1 = models[0]!;
    const ref = showcaseModelPrint(m1, variants, true);
    // Synchro sans changement : nouvelle date, même empreinte.
    expect(showcaseModelPrint({ ...m1, updatedAt: '2027-01-01T00:00:00Z', hlc: 'x', laborMinutes: 45 }, variants, true)).toBe(ref);
    // Champs publiés : nom, description, photo, collection, prix public, matière, archivage.
    expect(showcaseModelPrint({ ...m1, name: 'Triple lien doré' }, variants, true)).not.toBe(ref);
    expect(showcaseModelPrint({ ...m1, description: 'Nouveau' }, variants, true)).not.toBe(ref);
    expect(showcaseModelPrint({ ...m1, photoBlobIds: ['b2'] }, variants, true)).not.toBe(ref);
    expect(showcaseModelPrint({ ...m1, collection: 'Été' }, variants, true)).not.toBe(ref);
    expect(showcaseModelPrint(m1, variants.map((v) => (v.id === 'v1' ? { ...v, pricePublicCents: 7500 } : v)), true)).not.toBe(ref);
    expect(showcaseModelPrint(m1, variants.map((v) => (v.id === 'v1' ? { ...v, priceProCents: 1 } : v)), true)).toBe(ref);
    expect(showcaseModelPrint({ ...m1, archived: true }, variants, true)).toBe('absent');
    expect(showcaseModelPrint(undefined, variants, true)).toBe('absent');
    // Prix masqués : un changement de prix ne se voit pas.
    expect(showcaseModelPrint(m1, variants.map((v) => ({ ...v, pricePublicCents: v.pricePublicCents + 100 })), false)).toBe(showcaseModelPrint(m1, variants, false));
  });
  it('modèles modifiés depuis la publication : par empreinte, repli sur la date sans empreinte', () => {
    const publishedAt = '2026-12-01T00:00:00Z';
    const modelPrints = showcaseModelPrints(models, variants, { modelIds: ['m1'], showPrices: true });
    const s = { modelIds: ['m1'], showPrices: true, publishedAt, modelPrints };
    const touched = models.map((m) => ({ ...m, updatedAt: '2026-12-10T00:00:00Z' }));
    expect(changedShowcaseModels(touched, variants, s)).toBe(0);
    expect(changedShowcaseModels(touched.map((m) => ({ ...m, name: m.name + ' !' })), variants, s)).toBe(1);
    expect(changedShowcaseModels([], variants, s)).toBe(1);
    expect(changedShowcaseModels(touched, variants, { ...s, modelPrints: undefined })).toBe(1);
    expect(changedShowcaseModels(touched, variants, { ...s, publishedAt: undefined })).toBe(0);
  });
  it('slug et contrôle du contenu', () => {
    expect(slugify('Atelier des Lices — Rennes')).toBe('atelier-des-lices-rennes');
    expect(checkShowcase(null)).toEqual(['Contenu illisible.']);
    expect(checkShowcase({ version: 2, name: '', collections: [], outlets: [] })).toHaveLength(2);
  });
});

describe('boutique en ligne', () => {
  it('catalogue Squarespace avec stock, commandes importées puis annulées, fichier de retour', async () => {
    const store = await LocalStore.open('test-eshop', 'd1');
    await store.insert('workshop', { id: 'workshop', raisonSociale: 'Atelier test', hiddenModules: [] } as never).catch(() => {});
    const cat = prep(store, 'catalog', [
      'Product ID [Non Editable];Variant ID [Non Editable];Product URL;Title;SKU;Option Value 1;Price;Stock;Weight',
      'p1;v1;bague-galet;Bague Galet "Collection Rivage";SQ1;52;75.00;2;0.1',
      ';v2;;;SQ2;56;75.00;0;',
      'p2;v3;mono-ecume;Mono-boucle Écume;SQ3;;65.00;Unlimited;',
    ].join('\n'));
    const r = await commitImport(store, cat, { duplicates: 'skip', source: 'squarespace.csv' });
    expect(r).toMatchObject({ created: 3, models: 2, pieces: 2 });
    const galet = store.all('models').find((m) => m.name.startsWith('Bague Galet'))!;
    expect(galet).toMatchObject({ collection: 'Rivage', category: 'bague' });
    expect(store.all('variants').find((v) => v.sku === 'SQ1')!.eshop).toEqual({ platform: 'squarespace', productId: 'p1', variantId: 'v1', handle: 'bague-galet' });
    expect(store.all('pieces')).toHaveLength(2);
    expect(store.all('movements').every((m) => m.docType === 'inventory')).toBe(true);

    // Modèles lus sur la boutique : en ligne, liés, et déjà à jour (la boutique affiche ce qu'on vient d'importer)
    expect(eshopModels(store).map((r) => r.state)).toEqual(['synced', 'synced']);
    await markSent(store, eshopExportRows(store));
    expect(eshopModels(store).map((r) => r.state)).toEqual(['synced', 'synced']);
    await setOnline(store, [store.all('models').find((m) => m.name.startsWith('Mono'))!.id], false);
    expect(eshopExportRows(store)).toHaveLength(2);
    expect(eshopExportRows(store, { all: true })).toHaveLength(3);
    let rows = eshopExportRows(store);
    expect(rows.map((x) => [x.variant.sku, x.stock])).toEqual([['SQ1', 2], ['SQ2', 0]]);

    const orders = (text: string) => checkAgainstStore(store, prep(store, 'eshopOrders', text));
    const today = new Date().toLocaleDateString('sv-SE');
    const head = 'Order ID;Paid at;Billing Name;Lineitem name;Lineitem sku;Lineitem quantity;Lineitem price;Financial Status';
    // Commande antérieure au stock importé : déjà décomptée par la boutique
    expect(orders(`${head}\n999;2020-01-10;Ancienne;Bague Galet - 52;SQ1;1;75.00;paid`).rows[0]!.errors[0]).toMatch(/après cette commande/);
    const csvOrders = `${head}\n1001;${today};Camille D.;Bague Galet - 52;SQ1;1;75.00;paid\n1002;${today};Inès L.;Mono-boucle Écume;SQ3;1;65.00;paid`;
    const o = orders(csvOrders);
    expect(o.rows[0]!.meta.pieceIds).toHaveLength(1);
    expect(o.rows[1]!.errors[0]).toMatch(/Pas assez de pièces/);
    const res = await commitImport(store, o, { duplicates: 'skip', source: 'commandes.csv' });
    expect(res).toMatchObject({ created: 1, invalid: 1, clients: 1 });
    const sale = store.all('posSales')[0]!;
    expect(sale).toMatchObject({ channel: 'eshop', externalRef: '1001', buyerName: 'Camille D.', totalCents: 7500 });
    // L'acheteur a sa fiche client, reliée au ticket
    expect(store.get('clients', sale.clientId!)).toMatchObject({ kind: 'b2c', firstName: 'Camille', name: 'D.' });
    expect(new Date(sale.at).toLocaleDateString('sv-SE')).toBe(today);
    rows = eshopExportRows(store);
    expect(rows.find((x) => x.variant.sku === 'SQ1')!.stock).toBe(1);
    // Pièce vendue : le modèle est à remettre à jour sur la boutique
    expect(eshopModels(store).find((r) => r.model.name.startsWith('Bague'))!.state).toBe('changed');
    // Réimport : commande reconnue
    expect(orders(csvOrders).rows[0]!.duplicateOf).toBe(sale.id);
    // Même forcé (« importer quand même »), rien n'est vendu deux fois
    expect(await commitImport(store, orders(csvOrders), { duplicates: 'import', source: 'bis.csv' })).toMatchObject({ created: 0, skipped: 1 });
    expect(store.all('posSales')).toHaveLength(1);
    // Remboursée après import : signalée (retour à enregistrer), pas ignorée en silence
    const refunded = orders(csvOrders.replace(';paid\n1002', ';refunded\n1002'));
    expect(refunded.rows[0]!.errors[0]).toMatch(/après son import.*retour/);
    // Catalogue relu : chaque déclinaison est reconnue (même renommée côté boutique), aucune pièce en plus
    const reread = prep(store, 'catalog', 'Product ID [Non Editable];Variant ID [Non Editable];Title;SKU;Option Value 1;Price;Stock\np1;v1;Bague Galet renommée;SQ1;52;75.00;2');
    expect(reread.rows[0]!.duplicateOf).toBe(store.all('variants').find((v) => v.sku === 'SQ1')!.id);
    const before = store.all('pieces').length;
    await commitImport(store, reread, { duplicates: 'fill', source: 'relu.csv' });
    expect(store.all('pieces')).toHaveLength(before);
    // Annulation : contre-mouvement, la pièce revient à l'atelier
    const batch = store.all('importBatches').find((b) => b.source === 'commandes.csv')!;
    // (le ticket et la fiche client créée pour l'acheteur)
    expect(await undoImport(store, batch.id)).toEqual({ removed: 2, kept: 0 });
    expect(store.all('clients').filter((c) => !c.deletedAt)).toHaveLength(0);
    expect(eshopExportRows(store).find((x) => x.variant.sku === 'SQ1')!.stock).toBe(2);
  });
  it('ventes en ligne → clients : retrouvés par e-mail ou par nom, complétés, jamais en double', async () => {
    const store = await LocalStore.open('test-eshop-crm', 'd1');
    const model = await store.insert('models', { name: 'Jonc', category: 'bracelet', photoBlobIds: [], published: false, bom: [], laborMinutes: 0 });
    const cat = prep(store, 'catalog', 'Modèle;Déclinaison;Prix;Stock;Référence\nJonc;U;45;4;J1');
    await commitImport(store, cat, { duplicates: 'skip', source: 'cat.csv' });
    void model;
    const known = await store.insert('clients', { kind: 'b2c', name: 'Durand', firstName: 'Camille', email: 'camille@example.fr' });
    const today = new Date().toLocaleDateString('sv-SE');
    const head = 'Order ID;Email;Paid at;Lineitem quantity;Lineitem name;Lineitem price;Lineitem sku;Billing Name;Billing Address1;Billing City;Billing Zip;Billing Phone;Shipping City;Financial Status';
    const text = `${head}\n1;CAMILLE@example.fr;${today};1;Jonc;45;J1;Camille Durand;12 rue des Lices;Rennes;35000;0612345678;Brest;paid\n2;lea@example.fr;${today};1;Jonc;45;J1;Léa Martin;3 quai Vert;Nantes;44000;;;paid\n3;lea@example.fr;${today};1;Jonc;45;J1;Léa Martin;;;;;;paid`;
    const p = checkAgainstStore(store, prep(store, 'eshopOrders', text));
    expect(p.rows[0]!.meta.buyer).toMatchObject({ firstName: 'Camille', name: 'Durand', email: 'camille@example.fr', phone: '06 12 34 56 78', address: { line1: '12 rue des Lices', city: 'Rennes', postalCode: '35000' } });
    const r = await commitImport(store, p, { duplicates: 'skip', source: 'ventes.csv' });
    expect(r).toMatchObject({ created: 3, clients: 1, clientsLinked: 1 });
    // Fiche existante retrouvée par e-mail (casse ignorée) et complétée, jamais écrasée
    expect(store.get('clients', known.id)).toMatchObject({ name: 'Durand', phone: '06 12 34 56 78', address: { line1: '12 rue des Lices', city: 'Rennes' } });
    const live = store.all('clients').filter((c) => !c.deletedAt);
    expect(live).toHaveLength(2);
    const lea = live.find((c) => c.email === 'lea@example.fr')!;
    expect(lea).toMatchObject({ firstName: 'Léa', name: 'Martin', address: { city: 'Nantes' } });
    expect(store.all('posSales').map((x) => x.clientId).sort()).toEqual([known.id, lea.id, lea.id].sort());
  });
});
