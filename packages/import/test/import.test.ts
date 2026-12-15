import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  ENTITIES, norm, autoMap, decodeText, detectEntity, exportFields, formatValue, headerHash, importFields, isBlank, looksTabular, matchOption, parseBool, parseDate,
  parseEmail, parseFineness, parseList, parseMoney, parseNumber, parsePhone, parseWeightMg, prepareTable, readCsv, readFile, readPaste, readWorkbook, splitFullName,
  capitalizeName, templateGrid, detectEshop, firstImageUrl, imageUrls, fromSquarespaceJson, fromShopifyJson, squarespaceProductsGrid, shopifyProductsGrid, htmlToText, slugify, normalizeEshopTable, wooProductsGrid, etsyStockGrid, toCsv, toGrid, toTable, toXlsx, fillEmpty, getPath, setPath, type BuildContext, type ExportContext, type RawTable,
} from '../src';

let n = 0;
const ctx: BuildContext = { today: '2026-12-11', newId: () => `id${++n}`, resolve: (_k, name) => (name.toLowerCase() === 'bague galet' ? 'm1' : undefined), proRatio: 0.5 };

describe('conversions', () => {
  it('dates FR, ISO, Excel, en toutes lettres', () => {
    expect(parseDate('05/11/2026')).toBe('2026-11-05');
    expect(parseDate('5-11-26')).toBe('2026-11-05');
    expect(parseDate('2026-11-05T10:00')).toBe('2026-11-05');
    expect(parseDate('12 mars 2024')).toBe('2024-03-12');
    expect(parseDate('1er janvier 2025')).toBe('2025-01-01');
    expect(parseDate(45000)).toBe('2023-03-15');
    expect(parseDate('45000')).toBe('2023-03-15');
    expect(parseDate(new Date(2026, 0, 2))).toBe('2026-01-02');
    expect(parseDate(new Date('x'))).toBeNull();
    expect(parseDate('12/25/2026')).toBe('2026-12-25');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('bientôt')).toBeNull();
    expect(parseDate('')).toBeUndefined();
    expect(parseDate('—')).toBeUndefined();
  });
  it('nombres, montants, poids, titres', () => {
    expect(parseNumber('1 234,50')).toBe(1234.5);
    expect(parseNumber('1,234.50')).toBe(1234.5);
    expect(parseNumber('1.234.567')).toBe(1234567);
    expect(parseNumber('1,234,567')).toBe(1234567);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber(Infinity)).toBeNull();
    expect(parseMoney('69,90 €')).toBe(6990);
    expect(parseMoney('')).toBeUndefined();
    expect(parseWeightMg('3,2')).toBe(3200);
    expect(parseWeightMg('3,2 g')).toBe(3200);
    expect(parseWeightMg('450 mg')).toBe(450);
    expect(parseWeightMg('0,5 kg')).toBe(500000);
    expect(parseWeightMg('-2')).toBeNull();
    expect(parseWeightMg('lourd')).toBeNull();
    expect(parseWeightMg(undefined)).toBeUndefined();
    expect(parseFineness('750')).toBe(750);
    expect(parseFineness('18k')).toBe(750);
    expect(parseFineness('Or 18 carats')).toBe(750);
    expect(parseFineness('13 ct')).toBeNull();
    expect(parseFineness('0,925')).toBe(925);
    expect(parseFineness('92,5 %')).toBe(925);
    expect(parseFineness('925/1000')).toBe(925);
    expect(parseFineness('Argent 925')).toBe(925);
    expect(parseFineness('5000')).toBeNull();
    expect(parseFineness('massif')).toBeNull();
    expect(parseFineness('')).toBeUndefined();
  });
  it('oui/non, téléphone, e-mail, listes, noms', () => {
    expect(parseBool('Oui')).toBe(true);
    expect(parseBool('x')).toBe(true);
    expect(parseBool('✓')).toBe(true);
    expect(parseBool('☐')).toBe(false);
    expect(parseBool('non')).toBe(false);
    expect(parseBool(true)).toBe(true);
    expect(parseBool('peut-être')).toBeNull();
    expect(parseBool('')).toBeUndefined();
    expect(parsePhone(612345678)).toBe('06 12 34 56 78');
    expect(parsePhone('+33 6 12 34 56 78')).toBe('06 12 34 56 78');
    expect(parsePhone('0033612345678')).toBe('06 12 34 56 78');
    expect(parsePhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
    expect(parsePhone('')).toBeUndefined();
    expect(parseEmail('mailto:Camille@Example.fr')).toBe('camille@example.fr');
    expect(parseEmail('Camille <camille@example.fr>')).toBe('camille@example.fr');
    expect(parseEmail('pas un mail')).toBeNull();
    expect(parseEmail('')).toBeUndefined();
    expect(parseList('52, 54 ; 56')).toEqual(['52', '54', '56']);
    expect(parseList('')).toEqual([]);
    expect(splitFullName('DURAND Camille')).toEqual({ lastName: 'Durand', firstName: 'Camille' });
    expect(splitFullName('Camille Durand')).toEqual({ firstName: 'Camille', lastName: 'Durand' });
    expect(splitFullName('Durand, Camille')).toEqual({ lastName: 'Durand', firstName: 'Camille' });
    expect(splitFullName('Durand')).toEqual({ lastName: 'Durand' });
    expect(splitFullName('')).toEqual({});
    expect(capitalizeName('DE LA FONTAINE')).toBe('De La Fontaine');
    expect(isBlank('n/a')).toBe(true);
  });
  it('énumérations : exact, contenu, ambigu', () => {
    const metal = ENTITIES.catalog.fields.find((f) => f.key === 'metal')!.options!;
    expect(matchOption('Argent', metal)).toBe('ag');
    expect(matchOption('argent massif 925', metal)).toBe('ag');
    expect(matchOption('Or jaune 18k', metal)).toBe('au');
    expect(matchOption('', metal)).toBeUndefined();
    expect(matchOption('xyz', metal)).toBeUndefined();
  });
});

describe('lecture', () => {
  it('CSV point-virgule, en-tête décalé, doublons d’en-têtes', () => {
    const t = readCsv('Mon catalogue;;\nModèle;Prix;Prix\nCréoles Lune;69;\n;;\n', 'cat')!;
    expect(t.headers).toEqual(['Modèle', 'Prix', 'Prix (2)']);
    expect(t.rows).toEqual([['Créoles Lune', '69', '']]);
    expect(toTable('x', [['', '']], 'csv')).toBeNull();
  });
  it('décodage Windows-1252 et BOM', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x41]))).toBe('A');
    expect(decodeText(new Uint8Array([0x4d, 0xe9, 0x74, 0x61, 0x6c]))).toBe('Métal');
  });
  it('collage tabulé', () => {
    expect(looksTabular('a\tb\nc\td')).toBe(true);
    expect(looksTabular('bonjour')).toBe(false);
    expect(readPaste('Nom\tPrix\nLune\t69')!.rows).toEqual([['Lune', '69']]);
    expect(readPaste('Nom;Prix\nLune;69')!.headers).toEqual(['Nom', 'Prix']);
    expect(readPaste('   ')).toBeNull();
  });
  it('classeur Excel (une feuille par table) et aiguillage par extension', async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Nom', 'E-mail'], ['Durand', 'c@example.fr']]), 'Clients');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Date', 'Montant'], [new Date(2026, 10, 5), 84.9]]), 'Dépenses');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([]), 'Vide');
    const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    const tables = await readWorkbook(bytes, 'atelier.xlsx');
    expect(tables.map((t) => t.name)).toEqual(['Clients', 'Dépenses']);
    const file = (name: string, data: Uint8Array) => ({ name, arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer });
    expect(await readFile(file('a.xlsx', bytes))).toHaveLength(2);
    expect((await readFile(file('a.csv', new TextEncoder().encode('Nom;Prix\nLune;69'))))[0]!.rows).toHaveLength(1);
    await expect(readFile(file('a.csv', new TextEncoder().encode('Nom;Prix\n')))).rejects.toThrow(/aucune ligne/);
    await expect(readFile(file('a.numbers', bytes))).rejects.toThrow(/Exporter vers/);
    await expect(readFile(file('a.pdf', bytes))).rejects.toThrow(/non pris en charge/);
    const empty = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(empty, XLSX.utils.aoa_to_sheet([['Nom']]), 'A');
    await expect(readFile(file('b.xlsx', new Uint8Array(XLSX.write(empty, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)))).rejects.toThrow(/aucune ligne/);
  });
});

describe('correspondance des colonnes', () => {
  const t: RawTable = { name: 'Catalogue 2026', headers: ['Nom du produit', 'Matière', 'Titre', 'Poids (g)', 'Prix TTC', 'Prix revendeur', 'Divers'], rows: [], source: 'csv' };
  it('détecte l’entité et associe les colonnes', () => {
    expect(detectEntity(t).entity).toBe('catalog');
    expect(detectEntity(t, 'pieces')).toEqual({ entity: 'pieces', confidence: 1 });
    expect(detectEntity({ ...t, name: 'x', headers: ['zzz'] }).entity).toBeNull();
    const m = autoMap(t, 'catalog');
    expect(m).toMatchObject({ 'Nom du produit': '_model', Matière: 'metal', Titre: 'fineness', 'Poids (g)': 'refWeightMg', 'Prix TTC': 'pricePublicCents', 'Prix revendeur': 'priceProCents', Divers: '' });
    expect(autoMap(t, 'catalog', { Divers: 'finish' }).Divers).toBe('finish');
    expect(headerHash('catalog', t.headers)).toBe(headerHash('catalog', [...t.headers].reverse()));
    expect(importFields('materials').some((f) => f.key === '_stockNow')).toBe(false);
  });
  it('dépenses et clients', () => {
    expect(detectEntity({ name: 'Feuil1', headers: ['Date', 'Fournisseur', 'Libellé', 'Montant TTC', 'Paiement'], rows: [], source: 'xlsx' }).entity).toBe('expenses');
    expect(detectEntity({ name: 'Feuil1', headers: ['Prénom', 'Nom', 'E-mail', 'Téléphone', 'Ville'], rows: [], source: 'xlsx' }).entity).toBe('clients');
  });
});

const table = (headers: string[], rows: unknown[][], name = 'x'): RawTable => ({ name, headers, rows: rows as RawTable['rows'], source: 'csv' });
const prep = (entity: Parameters<typeof prepareTable>[1], t: RawTable, existing?: Map<string, string>) => prepareTable(t, entity, autoMap(t, entity), ctx, existing);

describe('préparation', () => {
  it('catalogue : modèle, prix pro calculé, titre obligatoire en or, doublons', () => {
    const p = prep('catalog', table(['Modèle', 'Déclinaison', 'Métal', 'Titre', 'Poids', 'Prix', 'Catégorie'], [
      ['Créoles Lune', 'Argent', 'Argent', '925', '3,2', '69', 'Créoles'],
      ['Créoles Lune', 'Or', 'Or', '', '3,4', '420', ''],
      ['Créoles Lune', 'Argent', 'Argent', '925', '3,2', '69', ''],
      ['', '', 'Laiton', '', '', '25', ''],
      ['Bague', '', 'Laiton', '750', '', '', 'truc'],
    ]), new Map([['x', 'y']]));
    const [a, b, c, d, e] = p.rows;
    expect(a!.record).toMatchObject({ label: 'Argent', metal: 'ag', fineness: 925, refWeightMg: 3200, pricePublicCents: 6900, priceProCents: 3450 });
    expect(a!.meta).toMatchObject({ model: 'Créoles Lune', category: 'boucles' });
    expect(b!.errors[0]).toMatch(/Titre/);
    expect(c!.duplicateOf).toBe('file');
    // Ligne sans modèle : déclinaison du modèle au-dessus (export Squarespace / Shopify, tableaux « à la main »)
    expect(d!.meta.model).toBe('Créoles Lune');
    expect(prep('catalog', table(['Modèle', 'Prix'], [['', '25']])).rows[0]!.errors).toContain('Modèle manquant');
    expect(e!.record.fineness).toBeUndefined();
    expect(e!.record.label).toBe('Unique');
    expect(e!.warnings.join()).toMatch(/Catégorie.*valeur par défaut|Prix public vide/);
  });
  it('clients : nom complet, boutique par SIRET, e-mail invalide, doublon existant', () => {
    const t = table(['Client', 'E-mail', 'SIRET', 'Tour de doigt', 'Anniversaire', 'Adresse', 'Adresse 2'], [
      ['DURAND Camille', 'camille@example.fr', '', '52, 54', '14/03/1990', '12 rue des Lices', 'Bât. B'],
      ['Boutique Marée', '', '123 456 789 00012', '', '', '', ''],
      ['Léa', 'pas-un-mail', '', '', '', '', ''],
      ['', 'sans.nom@example.fr', '', '', '', '', ''],
    ]);
    // Deux colonnes vers le même champ (choisi à la main dans l'assistant) : concaténées
    const p = prepareTable(t, 'clients', { ...autoMap(t, 'clients'), 'Adresse 2': 'address.line1' }, ctx, new Map([['e:camille example fr', 'c1']]));
    const [a, b, c, d] = p.rows;
    expect(a!.record).toMatchObject({ name: 'Durand', firstName: 'Camille', kind: 'b2c', ringSizes: ['52', '54'], birthday: '1990-03-14', address: { line1: '12 rue des Lices Bât. B' } });
    expect(a!.duplicateOf).toBe('c1');
    expect(b!.record).toMatchObject({ kind: 'b2b', siret: '12345678900012' });
    expect(c!.errors[0]).toMatch(/e-mail invalide/);
    expect(d!.record.name).toBe('sans.nom');
    expect(ENTITIES.clients.title({ name: 'Durand', firstName: 'Camille' })).toBe('Camille Durand');
    expect(ENTITIES.clients.title({})).toBe('Sans nom');
  });
  it('matières : type et unité déduits, stock de départ converti', () => {
    const p = prep('materials', table(['Nom', 'Métal', 'Titre', 'Stock', 'Seuil'], [
      ['Fil argent 0,8', 'Argent', '925', '42,5', '10'],
      ['Fermoirs mousqueton', '', '', '120', '20'],
      ['', 'Or', '750', '', ''],
      ['Plaque or', 'Or', '', '', ''],
      ['Perles', '', '', '-3', ''],
    ]));
    const [a, b, c, d, e] = p.rows;
    expect(a!.record).toMatchObject({ kind: 'metal', unit: 'mg', alertThreshold: 10000 });
    expect(a!.meta.initialQty).toBe(42500);
    expect(b!.record).toMatchObject({ kind: 'supply', unit: 'piece', alertThreshold: 20 });
    expect(b!.meta.initialQty).toBe(120);
    expect(c!.record.name).toBe('Or 750 ‰');
    expect(d!.errors[0]).toMatch(/Titre/);
    expect(e!.errors).toContain('Stock de départ négatif');
    expect(prep('materials', table(['Nom', 'Type'], [['Lingot', 'Métal']])).rows[0]!.record.metal).toBe('other');
  });
  it('pièces : modèle résolu ou signalé, série, référence en majuscules', () => {
    const p = prep('pieces', table(['Désignation', 'Référence', 'Modèle', 'Métal', 'Titre', 'Prix', 'Quantité', 'Poinçonnée'], [
      ['Bague Galet', 'gal-01', 'Bague Galet', 'Argent', '925', '85', '1', 'oui'],
      ['Puces', '', 'Inconnu', 'Laiton', '', '25', '12', ''],
      ['Rien', '', '', '', '', '', '0', ''],
    ]));
    const [a, b, c] = p.rows;
    expect(a!.record).toMatchObject({ ref: 'GAL-01', modelId: 'm1', hallmarked: true, priceProCents: 4250 });
    expect(a!.dedupeKey).toBe('r:gal 01');
    expect(b!.record.seriesQty).toBe(12);
    expect(b!.warnings[0]).toMatch(/introuvable/);
    expect(c!.errors).toContain('Quantité nulle');
    expect(ENTITIES.pieces.title({ ref: 'A', label: 'B' })).toBe('A · B');
  });
  it('dépenses : montant positif, libellé par défaut, nombre illisible', () => {
    const p = prep('expenses', table(['Date', 'Fournisseur', 'Montant', 'Catégorie', 'Paiement'], [
      ['05/11/2026', 'La Poste', '-12,40', 'Envoi', 'CB'],
      ['06/11/2026', '', '0', '', ''],
      ['demain', '', 'beaucoup', '', ''],
    ]));
    const [a, b, c] = p.rows;
    expect(a!.record).toMatchObject({ date: '2026-11-05', amountCents: 1240, category: 'transport', method: 'card', label: 'La Poste' });
    expect(b!.errors).toContain('Montant nul');
    expect(b!.record.label).toBe('Autre');
    expect(c!.errors.join()).toMatch(/date illisible.*montant illisible/);
  });
  it('fournisseurs', () => {
    const p = prep('suppliers', table(['Fournisseur', 'Téléphone'], [['Comptoir', '0123456789'], ['', '']]));
    expect(p.rows[0]!.record).toMatchObject({ kind: 'supplier', name: 'Comptoir', phone: '01 23 45 67 89' });
    expect(p.rows[1]!.errors[0]).toMatch(/Nom/);
  });
  it('fillEmpty ne remplace rien', () => {
    expect(fillEmpty({ name: 'A', email: '', address: { city: 'Rennes' }, tags: ['a'] }, { name: 'B', email: 'x@y.fr', address: { city: 'Brest', postalCode: '29200' }, tags: ['a', 'b'], id: 'z' }))
      .toEqual({ email: 'x@y.fr', address: { city: 'Rennes', postalCode: '29200' }, tags: ['a', 'b'] });
    const r: Record<string, unknown> = {};
    setPath(r, 'a.b', 1);
    expect(getPath(r, 'a.b')).toBe(1);
  });
});

describe('export', () => {
  const ectx: ExportContext = {
    get: (t, id) => (t === 'models' && id === 'm1' ? { name: 'Créoles Lune', collection: 'Marée', category: 'boucles', description: 'Martelées' } : t === 'clients' && id === 'c1' ? { name: 'Durand', firstName: 'Camille' } : undefined),
    computed: (e, _r, k) => (e === 'materials' ? 42500 : e === 'pieces' ? (k === '_status' ? 'En stock' : 'Atelier') : k === '_total' ? 6900 : 0),
  };
  it('grille, CSV Excel FR et modèle', async () => {
    const g = toGrid('catalog', [{ id: 'v1', modelId: 'm1', label: 'Argent', metal: 'ag', fineness: 925, refWeightMg: 3200, pricePublicCents: 6900, priceProCents: 3450 }], ectx);
    expect(g.headers.slice(0, 3)).toEqual(['Modèle', 'Collection', 'Catégorie']);
    expect(g.rows[0]!.slice(0, 9)).toEqual(['Créoles Lune', 'Marée', "Boucles d'oreilles", 'Argent', '', 'Argent', 925, '', 3.2]);
    const csv = toCsv({ headers: ['A', 'B'], rows: [[1.5, 'x;y'], ['"q"', '']] });
    expect(csv).toBe('﻿A;B\r\n1,5;"x;y"\r\n"""q""";');
    expect(toGrid('materials', [{ id: 'a', name: 'Fil', unit: 'mg' }], ectx).rows[0]).toContain(42.5);
    expect(toGrid('pieces', [{ id: 'p', ref: 'R', label: 'L', hallmarked: true }], ectx).rows[0]).toEqual(expect.arrayContaining(['En stock', 'Atelier', 'Oui']));
    expect(toGrid('orders', [{ id: 'o', clientId: 'c1', title: 'Alliance', type: 'custom', status: 'open', steps: [{ done: true }, { done: false }], createdAt: '2026-11-02T10:00:00Z' }], ectx).rows[0])
      .toEqual(['', '02/11/2026', 'Camille Durand', 'Alliance', 'Sur mesure', 'En cours', '', '1/2 étapes', '']);
    expect(toGrid('invoices', [{ id: 'i', kind: 'invoice', number: 'F-1', clientSnapshot: { name: 'Boutique' }, status: 'paid' }], ectx).rows[0]).toEqual(['Facture', 'F-1', '', '', 'Boutique', 69, 0, 'Payée', '']);
    expect(templateGrid('clients').headers).not.toContain('Nom complet');
    expect(templateGrid('materials').headers).toContain('Stock de départ');
    expect(exportFields('materials').map((f) => f.label)).toContain('Stock actuel');
    expect(formatValue({ key: 'x', label: 'x', type: 'list' }, ['a', 'b'])).toBe('a, b');
    expect(formatValue({ key: 'x', label: 'x', type: 'bool' }, false)).toBe('Non');
    const x = await toXlsx([{ name: 'Clients / pros', ...g }]);
    expect(XLSX.read(x).SheetNames).toEqual(['Clients   pros']);
  });
});

describe('boutiques en ligne', () => {
  it('reconnaît les exports et ignore les colonnes sans équivalent', () => {
    expect(detectEshop(['Product ID [Non Editable]', 'Title'])).toBe('squarespace');
    expect(detectEshop(['URL handle', 'Title'])).toBe('shopify');
    expect(detectEshop(['Name', 'Lineitem name'])).toBe('shopify');
    expect(detectEshop(['Nom', 'Prix'])).toBeUndefined();
    const t = table(['Product ID [Non Editable]', 'Variant ID [Non Editable]', 'Product Type [Non Editable]', 'Product Page', 'Product URL', 'Title', 'Description', 'SKU', 'Option Name 1', 'Option Value 1', 'Price', 'Stock', 'Categories', 'Weight', 'Visible'], []);
    const m = autoMap(t, 'catalog');
    expect(m).toMatchObject({ Title: '_model', 'Option Value 1': 'label', Price: 'pricePublicCents', SKU: 'sku', Stock: '_stock', Categories: '_category', 'Product ID [Non Editable]': '_eshopProduct', 'Variant ID [Non Editable]': '_eshopVariant', 'Product URL': '_eshopHandle', 'Product Type [Non Editable]': '', Weight: '', Visible: '' });
  });

  it('export produits Squarespace : variantes, stock, identifiants, collection entre guillemets', () => {
    const t = table(['Product ID [Non Editable]', 'Variant ID [Non Editable]', 'Product URL', 'Title', 'Description', 'SKU', 'Option Value 1', 'Price', 'Stock'], [
      ['p1', 'v1', 'bague-galet', 'Bague Galet "Collection Rivage" Hiver 2026', '<p>Bague <b>martelée</b>&nbsp;main</p>', 'SQ001', '52', '75.00', '1'],
      ['', 'v2', '', '', '', 'SQ002', '56', '75.00', '2'],
      ['p2', 'v3', 'mono-boucle-ecume', 'Mono-boucle Écume', '', 'SQ003', '', '65.00', 'Unlimited'],
      ['p3', 'v4', 'porte-cle-03', 'Porte clé INOX 03', '', 'SQ004', '', '48.00', 'beaucoup'],
    ]);
    const p = prepareTable(t, 'catalog', autoMap(t, 'catalog'), ctx);
    const [a, b, c, d] = p.rows;
    expect(a!.record).toMatchObject({ label: '52', sku: 'SQ001', pricePublicCents: 7500, eshop: { platform: 'squarespace', productId: 'p1', variantId: 'v1', handle: 'bague-galet' } });
    expect(a!.meta).toMatchObject({ model: 'Bague Galet "Collection Rivage" Hiver 2026', collection: 'Rivage', category: 'bague', stock: 1, description: 'Bague martelée main' });
    expect(b!.meta).toMatchObject({ model: 'Bague Galet "Collection Rivage" Hiver 2026', stock: 2 });
    expect(b!.record.eshop).toMatchObject({ productId: 'p1', variantId: 'v2' });
    expect(c!.meta).toMatchObject({ category: 'boucles' });
    expect(c!.meta.stock).toBeUndefined();
    expect(c!.record.label).toBe('Unique');
    expect(d!.errors[0]).toMatch(/Stock illisible/);
    expect(htmlToText('a<br>b<li>c</li>&amp;&lt;&gt;&quot;&#39;')).toBe('a\nbc\n&<>"’');
  });

  it('catalogue public Squarespace et Shopify (JSON)', () => {
    const sq = fromSquarespaceJson([{ items: [
      { id: 'p1', title: ' Bague Galet ', urlId: 'bague-galet', assetUrl: 'https://images.squarespace-cdn.com/a/galet.jpg', body: '<p>x</p>', categories: ['Bagues'], tags: ['hiver'], structuredContent: { variants: [{ id: 'v1', sku: 'SQ1', priceMoney: { value: '75.00' }, qtyInStock: 1, attributes: { Taille: '52' } }, { id: 'v2', sku: 'SQ2', price: 7500, unlimited: true, attributes: {} }] } },
      { id: 'p2', title: 'Vide', items: [{}, { assetUrl: 'https://images.squarespace-cdn.com/b/vide.jpg' }, { assetUrl: 'https://images.squarespace-cdn.com/b/vide2.jpg' }] },
    ] }]);
    expect(sq.platform).toBe('squarespace');
    expect(sq.rows).toEqual([
      ['p1', 'v1', 'bague-galet', 'Bague Galet', '<p>x</p>', 'SQ1', '52', '', '75.00', 1, 'Bagues', 'hiver', 'https://images.squarespace-cdn.com/a/galet.jpg'],
      ['p1', 'v2', 'bague-galet', 'Bague Galet', '<p>x</p>', 'SQ2', '', '', '75.00', 'Unlimited', 'Bagues', 'hiver', 'https://images.squarespace-cdn.com/a/galet.jpg'],
      ['p2', '', '', 'Vide', '', '', '', '', '', '', '', '', 'https://images.squarespace-cdn.com/b/vide.jpg https://images.squarespace-cdn.com/b/vide2.jpg'],
    ]);
    const prepared = prepareTable(sq, 'catalog', autoMap(sq, 'catalog'), ctx);
    expect(prepared.rows[0]!.record.eshop).toMatchObject({ platform: 'squarespace', productId: 'p1', variantId: 'v1' });
    expect(prepared.rows[0]!.meta.imageUrls).toEqual(['https://images.squarespace-cdn.com/a/galet.jpg']);
    const sh = fromShopifyJson([{ products: [{ id: 9, title: 'Jonc', handle: 'jonc', body_html: '', product_type: 'Bracelet', tags: ['a', 'b'], images: [{ src: 'https://cdn.shopify.com/jonc.jpg' }], variants: [{ id: 91, sku: 'J1', price: '45.00', option1: 'Default Title' }] }, { title: 'Sans variante', tags: 'x' }] }]);
    expect(sh.rows[0]).toEqual(['jonc', 'Jonc', '', 'Bracelet', 'a, b', 'J1', '', '', '45.00', '', '9', '91', 'https://cdn.shopify.com/jonc.jpg']);
    expect(sh.rows[1]![4]).toBe('x');
    const sp = prepareTable(sh, 'catalog', autoMap(sh, 'catalog'), ctx);
    expect(sp.rows[0]!.record.eshop).toMatchObject({ platform: 'shopify', handle: 'jonc', productId: '9', variantId: '91' });
    expect(sp.rows[0]!.meta.category).toBe('bracelet');
    expect(sp.rows[0]!.meta.imageUrls).toEqual(['https://cdn.shopify.com/jonc.jpg']);
  });

  it('photos du modèle : toutes les images d’un export, la première en tête', () => {
    expect(imageUrls('https://a.example/1.jpg https://a.example/2.jpg\nhttps://a.example/1.jpg,https://a.example/3.jpg')).toEqual(['https://a.example/1.jpg', 'https://a.example/2.jpg', 'https://a.example/3.jpg']);
    expect(imageUrls(Array.from({ length: 12 }, (_, i) => `https://a.example/${i}.jpg`).join(' '))).toHaveLength(10);
    expect(firstImageUrl('https://a.example/1.jpg https://a.example/2.jpg')).toBe('https://a.example/1.jpg');
    expect(firstImageUrl('http://a.example/1.jpg')).toBeUndefined();
    expect(firstImageUrl('')).toBeUndefined();
    const sq = table(['Product ID [Non Editable]', 'Variant ID [Non Editable]', 'Product Page', 'Title', 'Option Value 1', 'Price', 'Hosted Image URLs'], [
      ['p1', 'v1', 'shop', 'Bague Galet', '52', '75', 'https://images.squarespace-cdn.com/1.jpg https://images.squarespace-cdn.com/2.jpg'],
      ['', 'v2', '', '', '54', '75', ''],
    ]);
    const mSq = autoMap(sq, 'catalog');
    expect(mSq['Hosted Image URLs']).toBe('_image');
    const p = prepareTable(sq, 'catalog', mSq, ctx);
    expect(p.rows.map((r) => r.meta.imageUrls)).toEqual([['https://images.squarespace-cdn.com/1.jpg', 'https://images.squarespace-cdn.com/2.jpg'], ['https://images.squarespace-cdn.com/1.jpg', 'https://images.squarespace-cdn.com/2.jpg']]);
    const sh = table(['Handle', 'Title', 'Variant Price', 'Image Src', 'Image Position', 'Image Alt Text', 'Variant Image'], [['jonc', 'Jonc', '45', 'https://cdn.shopify.com/j.jpg', '1', 'Jonc', '']]);
    const mSh = autoMap(sh, 'catalog');
    expect(mSh['Image Src']).toBe('_image');
    expect(mSh['Image Position']).toBeFalsy();
    expect(mSh['Variant Image']).toBeFalsy();
    const et = table(['TITLE', 'CURRENCY_CODE', 'PRICE', 'IMAGE1', 'IMAGE2'], [['Jonc', 'EUR', '45', 'https://i.etsystatic.com/1.jpg', 'https://i.etsystatic.com/2.jpg']]);
    const mEt = autoMap(et, 'catalog');
    expect(mEt.IMAGE1).toBe('_image');
    expect(mEt.IMAGE2).toBeFalsy();
    // Shopify : images secondaires sur des lignes à part → rejoignent la première ligne du produit
    const shAll = normalizeEshopTable(table(['Handle', 'Title', 'Option1 Value', 'Variant SKU', 'Variant Price', 'Image Src'], [
      ['jonc', 'Jonc', '52', 'J52', '45', 'https://cdn.shopify.com/j1.jpg'],
      ['jonc', '', '54', 'J54', '45', ''],
      ['jonc', '', '', '', '', 'https://cdn.shopify.com/j2.jpg'],
      ['lune', 'Lune', '', 'L', '60', 'https://cdn.shopify.com/l.jpg'],
    ]));
    expect(shAll.rows.map((r) => r[5])).toEqual(['https://cdn.shopify.com/j1.jpg https://cdn.shopify.com/j2.jpg', '', 'https://cdn.shopify.com/l.jpg']);
    // Etsy : IMAGE1…IMAGE10 réunies
    const etAll = normalizeEshopTable(table(['TITLE', 'DESCRIPTION', 'PRICE', 'CURRENCY_CODE', 'QUANTITY', 'IMAGE1', 'IMAGE2'], [['Jonc', '', '45', 'EUR', '1', 'https://i.etsystatic.com/1.jpg', 'https://i.etsystatic.com/2.jpg']]));
    const pEt = prepareTable(etAll, 'catalog', autoMap(etAll, 'catalog'), ctx);
    expect(pEt.rows[0]!.meta.imageUrls).toEqual(['https://i.etsystatic.com/1.jpg', 'https://i.etsystatic.com/2.jpg']);
  });

  it('clients de la boutique (profils Squarespace) : coordonnées reconnues', () => {
    const t = table(['First Name', 'Last Name', 'Email', 'Phone Number', 'Address Line 1', 'Address Line 2', 'Zip', 'City', 'Accepts Marketing', 'Total Spent'], [
      ['Camille', 'Durand', 'camille@example.fr', '0612345678', '12 rue des Lices', 'Bât. B', '35000', 'Rennes', 'Yes', '120.00'],
    ]);
    const m = autoMap(t, 'clients');
    expect(m).toMatchObject({ 'First Name': 'firstName', 'Last Name': 'name', Email: 'email', 'Phone Number': 'phone', 'Address Line 1': 'address.line1', 'Address Line 2': 'address.line2', Zip: 'address.postalCode', City: 'address.city', 'Accepts Marketing': 'consentMarketing' });
    expect(m['Total Spent']).toBeFalsy();
    const p = prepareTable(t, 'clients', m, ctx);
    expect(p.rows[0]!.record).toMatchObject({ firstName: 'Camille', name: 'Durand', consentMarketing: true, address: { line1: '12 rue des Lices', line2: 'Bât. B', postalCode: '35000', city: 'Rennes' } });
  });

  it('commandes : articles d’une même commande, remboursements, doublons', () => {
    const t = table(['Name', 'Email', 'Financial Status', 'Paid at', 'Lineitem quantity', 'Lineitem name', 'Lineitem price', 'Lineitem sku', 'Billing Name', 'Payment Method', 'Cancelled at'], [
      ['#1001', 'c@example.fr', 'paid', '2026-12-05 10:12:00 +0100', '1', 'Bague Galet - 52', '75.00', 'SQ1', 'Camille Durand', 'Stripe', ''],
      ['#1001', '', '', '', '2', 'Mono-boucle Écume', '65.00', 'SQ3', '', '', ''],
      ['#1002', 'd@example.fr', 'refunded', '2026-12-06', '1', 'Jonc', '45.00', 'J1', 'Inès L.', '', ''],
      ['#1003', 'e@example.fr', 'paid', '2026-12-07', '1', 'Jonc', '45.00', 'J1', 'Léa M.', 'PayPal', '2026-12-08'],
      ['#1004', 'f@example.fr', 'pending', '2026-12-07', '0', 'Jonc', '45.00', 'J1', 'Léa M.', 'Bitcoin', ''],
    ]);
    const m = autoMap(t, 'eshopOrders');
    expect(m).toMatchObject({ Name: 'externalRef', 'Lineitem name': '_item', 'Lineitem sku': '_sku', 'Billing Name': 'buyerName' });
    const p = prepareTable(t, 'eshopOrders', m, ctx, new Map([['o:1004|j1|', 'x']]));
    const [a, b, c, d, e] = p.rows;
    expect(a!.record).toMatchObject({ externalRef: '1001', buyerName: 'Camille Durand', method: 'card' });
    expect(a!.meta).toMatchObject({ date: '2026-12-05', sku: 'SQ1', qty: 1, priceCents: 7500, email: 'c@example.fr' });
    expect(b!.record).toMatchObject({ externalRef: '1001', buyerName: 'Camille Durand' });
    expect(b!.meta).toMatchObject({ qty: 2, date: '2026-12-05' });
    expect(b!.duplicateOf).toBeUndefined();
    expect(c!.errors[0]).toMatch(/remboursée/);
    expect(d!.errors[0]).toMatch(/annulée/);
    expect(e!.errors.join()).toMatch(/non reçu.*Quantité nulle/);
    expect(e!.duplicateOf).toBe('x');
    expect(ENTITIES.eshopOrders.title(a!.record, a!.meta)).toBe('#1001 · Bague Galet - 52');
  });

  it('fichiers d’import produits pour Squarespace et Shopify', () => {
    const rows = [
      { model: { id: 'm1', name: 'Bague Galet', collection: 'Rivage', categoryLabel: 'Bague', description: 'Martelée', images: ['https://app.example/p/1.jpg'] }, variant: { label: '52', sku: 'SQ1', pricePublicCents: 7500, eshop: { platform: 'squarespace' as const, productId: 'p1', variantId: 'v1', handle: 'bague-galet' } }, stock: 1 },
      { model: { id: 'm1', name: 'Bague Galet' }, variant: { label: '56', pricePublicCents: 7500 }, stock: -1 },
      { model: { id: 'm2', name: 'Jonc Écume', images: ['https://app.example/p/2.jpg', 'https://app.example/p/3.jpg'] }, variant: { label: 'Unique', pricePublicCents: 4500 }, stock: 3 },
      { model: { id: 'm3', name: 'Puces' }, variant: { label: 'Argent poli', pricePublicCents: 3000 }, stock: 1 },
    ];
    const sq = squarespaceProductsGrid(rows);
    expect(sq.headers).toHaveLength(26);
    expect(sq.rows[0]!.slice(0, 11)).toEqual(['p1', 'v1', 'Physical', '', 'bague-galet', 'Bague Galet', 'Martelée', 'SQ1', 'Taille', '52', '']);
    expect(sq.rows[0]!.slice(18, 20)).toEqual(['', 'Bague, Rivage']);
    expect(squarespaceProductsGrid(rows, { productPage: 'shop' }).rows[0]![3]).toBe('shop');
    expect(sq.rows[1]!.slice(0, 6)).toEqual(['p1', '', 'Physical', '', '', '']);
    // Photos : produits créés par le fichier seulement, sur leur première ligne, séparées par des espaces
    expect(sq.rows.map((r) => r[25])).toEqual(['', '', 'https://app.example/p/2.jpg https://app.example/p/3.jpg', '']);
    expect(sq.rows[1]![17]).toBe('0');
    expect(sq.rows[2]!.slice(3, 10)).toEqual(['', 'jonc-ecume', 'Jonc Écume', '', '', '', '']);
    expect(sq.rows[2]![24]).toBe('No');
    const sh = shopifyProductsGrid(rows, { vendor: 'Atelier des Lices' });
    expect(sh.rows[0]!.slice(0, 11)).toEqual(['Bague Galet', 'bague-galet', 'Martelée', 'Atelier des Lices', 'Bague', 'Rivage', 'false', 'draft', 'SQ1', 'Taille', '52']);
    expect(sh.rows[2]!.slice(0, 2)).toEqual(['Jonc Écume', 'jonc-ecume']);
    expect(sh.rows[2]!.slice(9, 11)).toEqual(['Title', 'Default Title']);
    expect(sq.rows[3]![8]).toBe('Variante');
    expect(sh.rows[3]![9]).toBe('Variante');
    expect(slugify('Créoles « Lune » été')).toBe('creoles-lune-ete');
  });

  it('commandes Squarespace : champs de la commande sur la 1re ligne seulement', () => {
    const t = table(['Order ID', 'Email', 'Financial Status', 'Paid at', 'Created at', 'Lineitem quantity', 'Lineitem name', 'Lineitem price', 'Lineitem sku', 'Lineitem variant', 'Billing Name', 'Shipping Name', 'Cancelled at', 'Payment Method'], [
      ['00012', 'c@example.fr', 'PAID', '2026-12-05 10:12:00 +0100', '2026-12-05', '1', 'Bague Galet', '75.00', 'SQ1', 'Taille: 52', 'Camille D.', 'Camille D.', '', 'PAYPAL'],
      ['', '', '', '', '', '1', 'Puces', '30.00', 'SQ9', '', '', '', '', ''],
    ]);
    expect(detectEshop(t.headers)).toBe('squarespace');
    const p = prepareTable(t, 'eshopOrders', autoMap(t, 'eshopOrders'), ctx);
    expect(p.rows[0]!.errors).toEqual([]);
    expect(p.rows[1]!.record).toMatchObject({ externalRef: '00012', buyerName: 'Camille D.', method: 'transfer' });
    expect(p.rows[0]!.meta).toMatchObject({ date: '2026-12-05', variant: '52' });
    expect(p.rows[1]!.meta.date).toBe('2026-12-05');
  });

  it('Etsy : annonces dépliées par déclinaison, commandes en mois/jour/année, liste de stock', () => {
    const listings = table(['TITLE', 'DESCRIPTION', 'PRICE', 'CURRENCY_CODE', 'QUANTITY', 'TAGS', 'MATERIALS', 'IMAGE1', 'VARIATION 1 TYPE', 'VARIATION 1 NAME', 'VARIATION 1 VALUES', 'SKU'], [
      ['Bague Galet', 'Martelée', '75.00', 'EUR', '3', 'bague,argent', 'Argent sterling,Laiton', 'https://x', 'Taille', 'Taille', '52,54', 'BG'],
      ['Puces Écume', '', '30.00', 'EUR', '2', '', 'Laiton', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', '', ''],
    ]);
    expect(detectEshop(listings.headers)).toBe('etsy');
    const n = normalizeEshopTable(listings);
    expect(n.rows).toEqual([
      ['Bague Galet', 'Martelée', '52', '75.00', '', 'BG', 'Argent', 'bague,argent', 'https://x'],
      ['', '', '54', '75.00', '', '', 'Argent', '', ''],
      ['Puces Écume', '', '', '30.00', '2', '', 'Laiton', '', ''],
    ]);
    expect(normalizeEshopTable(table(['Nom'], [['x']])).headers).toEqual(['Nom']);
    const p = prepareTable(n, 'catalog', autoMap(n, 'catalog'), ctx);
    expect(p.rows[1]!.record).toMatchObject({ label: '54', metal: 'ag' });
    expect(p.rows[1]!.meta).toMatchObject({ model: 'Bague Galet', online: true });
    expect(p.rows[2]!.meta.stock).toBe(2);

    const orders = table(['Sale Date', 'Item Name', 'Buyer', 'Quantity', 'Price', 'Order ID', 'Variations', 'Payment Type', 'SKU'], [
      ['12/05/26', 'Bague Galet', 'Inès L.', '1', '75.00', '3301', 'Taille:52', 'online_cc', 'BG'],
      ['13/05/26', 'Puces', 'X', '1', '30', '3302', '', '', ''],
    ]);
    expect(detectEshop(orders.headers)).toBe('etsy');
    const o = prepareTable(orders, 'eshopOrders', autoMap(orders, 'eshopOrders'), ctx);
    expect(o.rows[0]!.meta).toMatchObject({ date: '2026-12-05', variant: '52', sku: 'BG' });
    expect(o.rows[0]!.record).toMatchObject({ externalRef: '3301', buyerName: 'Inès L.', method: 'card' });
    expect(o.rows[1]!.errors[0]).toMatch(/Date illisible/);

    const g = etsyStockGrid([{ model: { id: 'm', name: 'Bague Galet' }, variant: { label: '52', sku: 'BG', pricePublicCents: 7500 }, stock: 2 }, { model: { id: 'n', name: 'Puces' }, variant: { label: 'Unique', pricePublicCents: 3000 }, stock: -1 }]);
    expect(g.rows).toEqual([['Bague Galet', '52', 'BG', '75,00', '2'], ['Puces', '', '', '30,00', '0']]);
  });

  it('WooCommerce : produits variables (en-têtes français), statistiques des commandes, fichier de retour', () => {
    const products = table(['ID', 'Type', 'UGS', 'Nom', 'Publié', 'Description courte', 'Description', 'En stock ?', 'Stock', 'Tarif promo', 'Tarif régulier', 'Catégories', 'Parent', 'Nom de l’attribut 1', 'Valeur(s) de l’attribut 1', 'Poids (kg)'], [
      ['10', 'variable', 'BL', 'Bague Lune', '1', '<p>Martelée</p>', '', '1', '', '', '', 'Bijoux > Bagues, Nouveautés', '', 'Taille', '52, 54', '0.1'],
      ['11', 'variation', 'BL-52', 'Bague Lune - 52', '1', '', '', '1', '1', '', '75', '', 'id:10', 'Taille', '52', ''],
      ['12', 'variation', 'BL-54', 'Bague Lune - 54', '1', '', '', '0', '0', '', '75', '', 'BL', 'Taille', '54', ''],
      ['20', 'simple', 'PE', 'Puces Écume', '1', '', 'Puces\\nen argent', '1', '2', '', '30,00', 'Boucles', '', '', '', ''],
      ['30', 'grouped', '', 'Coffret', '1', '', '', '', '', '', '', '', '', '', '', ''],
      ['41', 'variation', 'JC-56', 'Jonc - 56', '1', '', '', '1', '1', '', '45', '', 'id:40', 'Taille', '56', ''],
    ]);
    expect(detectEshop(products.headers)).toBe('woocommerce');
    const n = normalizeEshopTable(products);
    expect(n.platform).toBe('woocommerce');
    expect(n.rows).toEqual([
      ['Bague Lune', '<p>Martelée</p>', '52', '75', '1', 'BL-52', 'Bagues', '10', '11'],
      ['', '', '54', '75', '0', 'BL-54', '', '10', '12'],
      ['Puces Écume', 'Puces\nen argent', '', '30,00', '2', 'PE', 'Boucles', '20', '20'],
      ['Jonc', '', '56', '45', '1', 'JC-56', '', '40', '41'],
    ]);
    const p = prepareTable(n, 'catalog', autoMap(n, 'catalog'), ctx);
    expect(p.rows[1]!.record).toMatchObject({ label: '54', sku: 'BL-54', pricePublicCents: 7500, eshop: { platform: 'woocommerce', productId: '10', variantId: '12' } });
    expect(p.rows[1]!.meta).toMatchObject({ model: 'Bague Lune', category: 'bague', description: 'Martelée' });
    expect(p.rows[2]!.meta).toMatchObject({ stock: 2 });

    const orders = table(['Date', 'Order #', 'Status', 'Customer', 'Customer type', 'Product(s)', 'Items sold', 'Coupon(s)', 'Net sales'], [
      ['2026-12-05 10:12:00', '1042', 'Completed', 'Lucie M.', 'new', 'Bague Lune - 52', '1', '', '75.00'],
      ['2026-12-06 09:00:00', '1043', 'Processing', 'Sarah K.', 'returning', 'Puces Écume, Bague Lune - 54', '2', '', '105.00'],
      ['2026-12-07 09:00:00', '1044', 'Refunded', 'X', 'new', 'Puces Écume', '1', '', '0'],
    ]);
    expect(detectEshop(orders.headers)).toBe('woocommerce');
    const no = normalizeEshopTable(orders);
    expect(no.rows).toEqual([
      ['1042', '2026-12-05 10:12:00', 'Lucie M.', 'Bague Lune - 52', '1', '75.00', 'Completed'],
      ['1043', '2026-12-06 09:00:00', 'Sarah K.', 'Puces Écume', '1', '', 'Processing'],
      ['1043', '2026-12-06 09:00:00', 'Sarah K.', 'Bague Lune - 54', '1', '', 'Processing'],
      ['1044', '2026-12-07 09:00:00', 'X', 'Puces Écume', '1', '', 'Refunded'],
    ]);
    const o = prepareTable(no, 'eshopOrders', autoMap(no, 'eshopOrders'), ctx);
    expect(o.rows[0]!.record).toMatchObject({ externalRef: '1042', buyerName: 'Lucie M.' });
    expect(o.rows[0]!.meta).toMatchObject({ date: '2026-12-05', item: 'Bague Lune - 52', qty: 1, priceCents: 7500 });
    expect(o.rows[3]!.errors[0]).toMatch(/remboursée/);

    const W = 'woocommerce' as const;
    const g = wooProductsGrid([
      { model: { id: 'm1', name: 'Bague Lune' }, variant: { label: '52', sku: 'BL-52', pricePublicCents: 7800, eshop: { platform: W, productId: '10', variantId: '11' } }, stock: 1 },
      { model: { id: 'm1', name: 'Bague Lune' }, variant: { label: '56', sku: 'BL-56', pricePublicCents: 7800 }, stock: 2 },
      { model: { id: 'm2', name: 'Puces Écume' }, variant: { label: 'Unique', sku: 'PE', pricePublicCents: 3000, eshop: { platform: W, productId: '20', variantId: '20' } }, stock: 0 },
      { model: { id: 'm3', name: 'Jonc Neuf' }, variant: { label: '54', pricePublicCents: 4500 }, stock: 1 },
    ]);
    expect(g.headers.slice(0, 4)).toEqual(['ID', 'Type', 'SKU', 'Name']);
    expect(g.rows).toEqual([
      ['10', 'variable', '', 'Bague Lune', '1', '', '', '', '', 'Taille', '52, 56', '1', '0'],
      ['11', 'variation', 'BL-52', 'Bague Lune - 52', '1', '1', '1', '78.00', 'id:10', 'Taille', '52', '', '0'],
      ['', 'variation', 'BL-56', 'Bague Lune - 56', '1', '1', '2', '78.00', 'id:10', 'Taille', '56', '', '0'],
      ['20', 'simple', 'PE', 'Puces Écume', '1', '0', '0', '30.00', '', '', '', '', ''],
      ['', 'variable', 'OS-jonc-neuf', 'Jonc Neuf', '-1', '', '', '', '', 'Taille', '54', '1', '0'],
      ['', 'variation', '', 'Jonc Neuf - 54', '1', '1', '1', '45.00', 'OS-jonc-neuf', 'Taille', '54', '', '0'],
    ]);
  });

  it('doublons : identifiant de boutique ou référence d’une fiche renommée, même article deux fois dans une commande', () => {
    const t = table(['Product ID [Non Editable]', 'Variant ID [Non Editable]', 'Title', 'SKU', 'Option Value 1', 'Price'], [
      ['p1', 'v1', 'Bague Galet (nouveau nom)', 'X1', '52', '75'],
      ['p2', 'v9', 'Jonc', 'J-1', '', '45'],
      ['p3', 'v3', 'Neuf', '', '', '10'],
    ]);
    const p = prepareTable(t, 'catalog', autoMap(t, 'catalog'), ctx, new Map([['sv:squarespace:v1', 'var1'], [`sku:${norm('J-1')}`, 'var2']]));
    expect(p.rows.map((r) => r.duplicateOf)).toEqual(['var1', 'var2', undefined]);

    const o = table(['Order ID', 'Lineitem name', 'Lineitem sku', 'Lineitem quantity'], [['7', 'Puces', 'P', '1'], ['', 'Puces', 'P', '1'], ['', 'Puces', 'P', '1']]);
    const po = prepareTable(o, 'eshopOrders', autoMap(o, 'eshopOrders'), ctx, new Map([['o:7|p|#2', 'sale']]));
    expect(po.rows.map((r) => r.dedupeKey)).toEqual(['o:7|p|', 'o:7|p|#2', 'o:7|p|#3']);
    expect(po.rows.map((r) => r.duplicateOf)).toEqual([undefined, 'sale', undefined]);
  });
});
