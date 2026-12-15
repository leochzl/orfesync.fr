import { describe, expect, it } from 'vitest';
import {
  diffPhotoFolder, emptyPhotoIndex, fileSlug, folderRenames, NO_MODEL_FOLDER, parsePhotoIndex, photoExt, photoPlanPrint, planPhotoFolder,
  renameInIndex, safeName, serializePhotoIndex, type PhotoBlob, type PhotoIndex,
} from '../src/photo-folder';

const blob = (id: string, mime = 'image/jpeg', extra: Partial<PhotoBlob> = {}): [string, PhotoBlob] => [id, { id, mime, ...extra }];
const idx = (files: Record<string, string>, folders: Record<string, string> = {}): PhotoIndex => ({ files, folders });

describe('dossier Photos : plan', () => {
  it('range les photos par modèle, pièces comprises, et laisse de côté le reste', () => {
    const blobs = new Map([blob('b1'), blob('b2', 'image/png'), blob('b3'), blob('b4'), blob('pdf', 'application/pdf'), blob('gone', 'image/jpeg', { deletedAt: 'x' }), blob('id-card')]);
    const want = planPhotoFolder({
      models: [
        { id: 'm1', name: 'Bague Lune', photoBlobIds: ['b1', 'b2', 'missing', 'pdf'] },
        { id: 'm2', name: 'Ancien', photoBlobIds: ['b4'], deletedAt: 'x' },
        { id: 'm3', name: 'Sans photo', photoBlobIds: [] },
      ],
      pieces: [
        { id: 'p1', ref: 'LUN-26A-0002', modelId: 'm1', photoBlobIds: ['b3', 'gone'] },
        { id: 'p2', ref: 'XX-1', photoBlobIds: ['b4'] },
        { id: 'p3', ref: 'XX-2', modelId: 'm2', photoBlobIds: ['b4'] },
        { id: 'p4', ref: 'XX-3', photoBlobIds: [] },
        { id: 'p5', ref: 'XX-4', photoBlobIds: ['b1'], deletedAt: 'x' },
      ],
      blobs,
    });
    expect(want.files).toEqual({
      'Bague Lune/bague-lune-1.jpg': 'b1',
      'Bague Lune/bague-lune-2.png': 'b2',
      'Bague Lune/LUN-26A-0002-1.jpg': 'b3',
      [`${NO_MODEL_FOLDER}/XX-1-1.jpg`]: 'b4',
      [`${NO_MODEL_FOLDER}/XX-2-1.jpg`]: 'b4',
    });
    expect(want.folders).toEqual({ 'Bague Lune': 'm1' });
    expect(Object.values(want.files)).not.toContain('id-card');
  });

  it('départage les modèles du même nom', () => {
    const blobs = new Map([blob('a'), blob('b'), blob('c'), blob('d')]);
    const want = planPhotoFolder({
      models: [
        { id: 'm1', name: 'Lune', photoBlobIds: ['a'] },
        { id: 'm2', name: 'Lune', refPrefix: 'LNB', photoBlobIds: ['b'] },
        { id: 'm3', name: 'lune', photoBlobIds: ['c'] },
        { id: 'm4', name: 'Pièces sans modèle', photoBlobIds: ['d'] },
      ],
      pieces: [],
      blobs,
    });
    expect(Object.keys(want.files).sort()).toEqual(['Lune (2)/lune-1.jpg', 'Lune (LNB)/lune-1.jpg', 'Pièces sans modèle (2)/pieces-sans-modele-1.jpg', 'lune/lune-1.jpg']);
  });

  it('noms sûrs', () => {
    expect(safeName(' Bague / Lune : or?  ')).toBe('Bague - Lune - or-');
    expect(safeName('...')).toBe('Sans nom');
    expect(fileSlug('Collier Étoile')).toBe('collier-etoile');
    expect(fileSlug('***')).toBe('photo');
    expect(photoExt('image/webp')).toBe('webp');
    expect(photoExt('image/heic')).toBe('heic');
  });
});

describe('dossier Photos : renommage et différences', () => {
  it('modèle renommé → dossier renommé, puis seules ses photos de modèle changent de nom', () => {
    const blobs = new Map([blob('b1'), blob('b2')]);
    const have = idx({ 'Lune/lune-1.jpg': 'b1', 'Lune/LUN-1-1.jpg': 'b2' }, { Lune: 'm1' });
    const want = planPhotoFolder({ models: [{ id: 'm1', name: 'Lune dorée', photoBlobIds: ['b1'] }], pieces: [{ id: 'p', ref: 'LUN-1', modelId: 'm1', photoBlobIds: ['b2'] }], blobs });
    const renames = folderRenames(want, have);
    expect(renames).toEqual([{ from: 'Lune', to: 'Lune dorée' }]);
    const after = renameInIndex(have, 'Lune', 'Lune dorée');
    expect(after).toEqual(idx({ 'Lune dorée/lune-1.jpg': 'b1', 'Lune dorée/LUN-1-1.jpg': 'b2' }, { 'Lune dorée': 'm1' }));
    const d = diffPhotoFolder(want, after);
    expect(d.upload).toEqual([{ path: 'Lune dorée/lune-doree-1.jpg', blobId: 'b1' }]);
    expect(d.remove).toEqual(['Lune dorée/lune-1.jpg']);
    expect(d.emptied).toEqual([]);
    expect(folderRenames(want, after)).toEqual([]);
  });

  it('pas de renommage si le nom est pris ou si l’ancien dossier est repris', () => {
    // échange de noms entre deux modèles : on renvoie les fichiers plutôt que de renommer
    const have = idx({ 'A/a-1.jpg': 'x', 'B/b-1.jpg': 'y' }, { A: 'm1', B: 'm2' });
    expect(folderRenames(idx({ 'B/b-1.jpg': 'x', 'A/a-1.jpg': 'y' }, { B: 'm1', A: 'm2' }), have)).toEqual([]);
    // nouveau nom déjà présent (dossier « Pièces sans modèle » ou autre)
    expect(folderRenames(idx({ 'C/c-1.jpg': 'x' }, { C: 'm1' }), idx({ 'A/a-1.jpg': 'x', 'C/z.jpg': 'z' }, { A: 'm1' }))).toEqual([]);
    // modèle inconnu de l'index (première version)
    expect(folderRenames(idx({ 'C/c-1.jpg': 'x' }, { C: 'm1' }), idx({ 'A/a-1.jpg': 'x' }))).toEqual([]);
  });

  it('diff : envoie le nouveau et le changé, retire le reste, signale les dossiers vidés', () => {
    const d = diffPhotoFolder(
      idx({ 'A/a-1.jpg': 'b1', 'A/a-2.jpg': 'b9', 'B/b-1.jpg': 'b2' }, { A: 'm1', B: 'm2' }),
      idx({ 'A/a-1.jpg': 'b1', 'A/a-2.jpg': 'b3', 'A/a-3.jpg': 'b5', 'Old/o-1.jpg': 'b4' }, { A: 'm1', Old: 'm9', Vide: 'm8' }),
    );
    expect(d.upload).toEqual([{ path: 'A/a-2.jpg', blobId: 'b9' }, { path: 'B/b-1.jpg', blobId: 'b2' }]);
    expect(d.remove).toEqual(['A/a-3.jpg', 'Old/o-1.jpg']);
    expect(d.emptied).toEqual(['Old', 'Vide']);
  });
});

describe('dossier Photos : index', () => {
  it('empreinte stable', () => {
    expect(photoPlanPrint(idx({ a: '1', b: '2' }, { A: 'm' }))).toBe(photoPlanPrint(idx({ b: '2', a: '1' }, { A: 'm' })));
    expect(photoPlanPrint(idx({ a: '1' }))).not.toBe(photoPlanPrint(idx({ a: '2' })));
    expect(photoPlanPrint(idx({ a: '1' }, { A: 'm1' }))).not.toBe(photoPlanPrint(idx({ a: '1' }, { A: 'm2' })));
  });

  it('lecture tolérante, aller-retour, ancienne version', () => {
    expect(parsePhotoIndex(null)).toEqual(emptyPhotoIndex());
    expect(parsePhotoIndex('pas du json')).toEqual(emptyPhotoIndex());
    expect(parsePhotoIndex('[1]')).toEqual(emptyPhotoIndex());
    expect(parsePhotoIndex('null')).toEqual(emptyPhotoIndex());
    expect(parsePhotoIndex('{"a":"1","b":2}')).toEqual(idx({ a: '1' }));
    const i = idx({ 'A/a-1.jpg': 'x' }, { A: 'm1' });
    expect(parsePhotoIndex(serializePhotoIndex(i))).toEqual(i);
    expect(parsePhotoIndex('{"v":2,"files":[],"folders":null}')).toEqual(emptyPhotoIndex());
  });
});
