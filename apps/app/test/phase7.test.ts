import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalStore, type Model, type Variant } from '@orfesync/db-local';
import { checkShowcase, slugify } from '@orfesync/db-server/showcase';
import { applyImport, mapHeaders, CATALOG_FIELDS, parseCsv, parseFineness, parseMetal, planCatalog, planClients, undoImport } from '@/lib/domain/csv-import';
import { buildShowcasePayload } from '@/lib/domain/showcase';

const base = { createdAt: '', updatedAt: '', hlc: '', deviceId: 'd' };

describe('lecture CSV', () => {
  it('détecte le séparateur, gère guillemets, BOM et lignes vides', () => {
    expect(parseCsv('﻿Nom;Prix\r\n"Bague ""Lune""";45,00\r\n\r\nCollier;80\n')).toEqual([['Nom', 'Prix'], ['Bague "Lune"', '45,00'], ['Collier', '80']]);
    expect(parseCsv('a,b\n"x, y",2')).toEqual([['a', 'b'], ['x, y', '2']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('reconnaît les en-têtes usuels', () => {
    const m = mapHeaders(['Désignation', 'Matière', 'Titre', 'Poids (g)', 'Prix TTC', 'Prix pro'], CATALOG_FIELDS);
    expect(m).toMatchObject({ name: 0, metal: 1, fineness: 2, weight: 3, pricePublic: 4, pricePro: 5, collection: -1 });
  });
  it('lit métal et titre', () => {
    expect(parseMetal('Argent massif')).toBe('ag');
    expect(parseMetal('Or jaune')).toBe('au');
    expect(parseMetal('Laiton doré')).toBe('brass');
    expect(parseMetal('Résine')).toBe('other');
    expect(parseFineness('18 carats')).toBe(750);
    expect(parseFineness('925')).toBe(925);
    expect(parseFineness('2000')).toBeUndefined();
  });
});

describe('plans d’import', () => {
  it('catalogue : une ligne par déclinaison, prix pro par défaut, lignes sans nom ignorées', () => {
    const p = planCatalog(parseCsv('Nom;Déclinaison;Matière;Titre;Poids;Prix\nTriple lien;Argent;Argent;925;3,2;69\nTriple lien;Or;Or;18k;3,4;420\n;x;;;;\nBague fine;;Laiton;;;25'));
    expect(p.rows).toHaveLength(3);
    expect(p.rows[0]).toMatchObject({ name: 'Triple lien', variant: 'Argent', metal: 'ag', fineness: 925, weightMg: 3200, pricePublicCents: 6900, priceProCents: 3450, category: 'autre' });
    expect(p.rows[1]).toMatchObject({ fineness: 750 });
    expect(p.rows[2]).toMatchObject({ variant: 'Unique', category: 'bague', metal: 'brass', fineness: undefined });
    expect(p.skipped).toEqual([{ line: 4, reason: 'Nom vide' }]);
    expect(planCatalog([['Prix'], ['3']]).skipped[0]!.reason).toMatch(/Nom/);
  });
  it('clients : particuliers et boutiques, e-mails contrôlés', () => {
    const p = planClients(parseCsv('Nom,Prénom,Email,Ville,Type,SIRET\nMartin,Camille,CAMILLE@exemple.fr,Lyon,,\nLa Boutique,,shop@exemple.fr,Nantes,Boutique,\nDupont,,pas-un-mail,,,'));
    expect(p.rows).toEqual([
      { kind: 'b2c', name: 'Martin', firstName: 'Camille', email: 'camille@exemple.fr', address: { line1: undefined, postalCode: undefined, city: 'Lyon' } },
      { kind: 'b2b', name: 'La Boutique', email: 'shop@exemple.fr', address: { line1: undefined, postalCode: undefined, city: 'Nantes' } },
    ]);
    expect(p.skipped[0]!.reason).toMatch(/E-mail invalide/);
  });
});

describe('import puis annulation', () => {
  it('crée modèles, déclinaisons et clients, sans doublon, puis annule', async () => {
    const store = await LocalStore.open('test-import', 'd1');
    const catalog = planCatalog(parseCsv('Nom;Déclinaison;Prix\nTriple lien;S;69\nTriple lien;M;72')).rows;
    const clients = planClients(parseCsv('Nom;Email\nMartin;m@exemple.fr\nMartin bis;m@exemple.fr')).rows;
    expect(await applyImport(store, 'test.csv', { catalog, clients })).toBe(4);
    expect(store.all('models')).toHaveLength(1);
    expect(store.all('variants')).toHaveLength(2);
    expect(store.all('clients')).toHaveLength(1);
    const batch = store.all('importBatches')[0]!;
    const v = store.all('variants')[0]!;
    await store.update('variants', v.id, { label: 'S (modifiée)' });
    expect(await undoImport(store, batch.id)).toEqual({ removed: 3, kept: 1 });
    expect(store.all('models').filter((m) => !m.deletedAt)).toHaveLength(0);
    expect(await undoImport(store, batch.id)).toEqual({ removed: 0, kept: 0 });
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
  it('slug et contrôle du contenu', () => {
    expect(slugify('Atelier des Lices — Rennes')).toBe('atelier-des-lices-rennes');
    expect(checkShowcase(null)).toEqual(['Contenu illisible.']);
    expect(checkShowcase({ version: 2, name: '', collections: [], outlets: [] })).toHaveLength(2);
  });
});
