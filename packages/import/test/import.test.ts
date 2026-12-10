import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  ENTITIES, autoMap, decodeText, detectEntity, exportFields, formatValue, headerHash, importFields, isBlank, looksTabular, matchOption, parseBool, parseDate,
  parseEmail, parseFineness, parseList, parseMoney, parseNumber, parsePhone, parseWeightMg, prepareTable, readCsv, readFile, readPaste, readWorkbook, splitFullName,
  capitalizeName, templateGrid, toCsv, toGrid, toTable, toXlsx, fillEmpty, getPath, setPath, type BuildContext, type ExportContext, type RawTable,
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
    expect(d!.errors).toContain('Modèle manquant');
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
