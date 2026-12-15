import { describe, expect, it } from 'vitest';
import {
  autoView,
  buildCatalogPayload,
  categoryLabel,
  groupCatalog,
  metalLabel,
  monogram,
  pendingNotice,
  priceRange,
  upgradePayload,
  variantDetails,
  type BuildInput,
  type PortalPayloadV1,
} from '../src';

const NOW = new Date('2026-12-15T10:00:00Z');

function input(over: Partial<BuildInput> = {}): BuildInput {
  return {
    workshop: { name: 'Atelier des Lices', logo: 'https://x/logo.jpg', accent: '#8a2b3c', city: 'Rennes' },
    shop: 'Maison Garance',
    number: 'D-26-0002',
    startDate: '2026-11-24',
    dueDate: '2027-03-24',
    status: 'active',
    cancelHours: 24,
    pieces: [
      { ref: 'LUN-26-0001', label: 'Lune — 16 cm', pricePublicCents: 3_900, modelId: 'm1', variantId: 'v1' },
      { ref: 'LUN-26-0002', label: 'Lune — 16 cm', pricePublicCents: 3_900, modelId: 'm1', variantId: 'v1' },
      { ref: 'LUN-26-0004', label: 'Lune — 18 cm', pricePublicCents: 4_200, modelId: 'm1', variantId: 'v2', photo: 'https://x/p.jpg' },
      { ref: 'ECL-26-0001', label: 'Éclat — T52', pricePublicCents: 54_000, modelId: 'm2', variantId: 'v3' },
      { ref: 'OLD-1', label: 'Pièce sans modèle', pricePublicCents: 1_000 },
    ],
    models: [
      { id: 'm1', name: 'Lune', collection: 'Ciel', category: 'bracelet', description: ' Croissant de lune. ', photos: ['https://x/1.jpg', 'https://x/2.jpg'] },
      { id: 'm2', name: 'Éclat', category: 'bague', photos: [] },
      { id: 'm3', name: 'Absent du lot', category: 'bague', photos: ['https://x/3.jpg'] },
    ],
    variants: [
      { id: 'v1', modelId: 'm1', label: 'Laiton doré — 16 cm', size: '16 cm', metal: 'brass', finish: 'doré', refWeightMg: 2_400, pricePublicCents: 3_900 },
      { id: 'v2', modelId: 'm1', label: 'Laiton doré — 18 cm', size: '18 cm', metal: 'brass', finish: 'doré', refWeightMg: 2_600, pricePublicCents: 4_200 },
      { id: 'v3', modelId: 'm2', label: 'Or jaune — T52', size: '52', metal: 'au', fineness: 750, refWeightMg: 2_600, pricePublicCents: 54_000 },
      { id: 'v9', modelId: 'm3', label: 'Autre', pricePublicCents: 1 },
    ],
    sold: [{ ref: 'LUN-26-0002', at: '2026-12-10T12:00:00Z', source: 'portal' }],
    now: NOW,
    ...over,
  };
}

describe('buildCatalogPayload', () => {
  it('ne garde que les modèles et déclinaisons du lot', () => {
    const p = buildCatalogPayload(input());
    expect(p.v).toBe(2);
    expect(p.publishedAt).toBe(NOW.toISOString());
    expect(p.models.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(p.models[0]!.variants.map((v) => v.id)).toEqual(['v1', 'v2']);
    expect(p.models[0]!.description).toBe('Croissant de lune.');
    expect(p.workshop).toEqual({ name: 'Atelier des Lices', logo: 'https://x/logo.jpg', accent: '#8a2b3c', city: 'Rennes' });
  });

  it('liste blanche : aucun champ interne, poids masqué par défaut', () => {
    const dirty = input({
      pieces: [{ ref: 'A', label: 'A', pricePublicCents: 100, modelId: 'm2', variantId: 'v3', priceProCents: 50, costCents: 20 } as never],
      variants: [{ id: 'v3', modelId: 'm2', label: 'X', pricePublicCents: 100, refWeightMg: 2_000, priceProCents: 80, bom: [] } as never],
      models: [{ id: 'm2', name: 'M', photos: [], bom: [], laborMinutes: 90 } as never],
      workshop: { name: 'W', accent: 'rouge', siret: '123' } as never,
    });
    const json = JSON.stringify(buildCatalogPayload(dirty));
    for (const k of ['priceProCents', 'costCents', 'bom', 'laborMinutes', 'siret', 'weightMg', 'accent', 'ratePct']) expect(json).not.toContain(k);
    const withWeight = buildCatalogPayload({ ...dirty, showWeight: true });
    expect(withWeight.models[0]!.variants[0]!.weightMg).toBe(2_000);
  });

  it('lien du catalogue facultatif, photos limitées à 10', () => {
    const p = buildCatalogPayload(input({ catalogUrl: 'https://app/c/x', models: [{ id: 'm1', name: 'Lune', photos: Array.from({ length: 14 }, (_, i) => `u${i}`) }] }));
    expect(p.catalogUrl).toBe('https://app/c/x');
    expect(p.models[0]!.photos).toHaveLength(10);
    expect(buildCatalogPayload(input()).catalogUrl).toBeUndefined();
  });

  it('heure courante par défaut', () => {
    const { now: _now, ...rest } = input();
    expect(Date.parse(buildCatalogPayload(rest).publishedAt)).toBeGreaterThan(0);
  });
});

describe('groupCatalog', () => {
  const payload = buildCatalogPayload(input());

  it('modèles → déclinaisons → pièces, ventes à part', () => {
    const g = groupCatalog(payload, payload.sold.map((s) => s.ref.toLowerCase()));
    const lune = g.find((m) => m.id === 'm1')!;
    expect(lune.available).toBe(2);
    expect(lune.soldCount).toBe(1);
    expect(lune.variants.map((v) => [v.id, v.available.length, v.sold.length])).toEqual([['v1', 1, 1], ['v2', 1, 0]]);
    expect(lune.minPriceCents).toBe(3_900);
    expect(lune.maxPriceCents).toBe(4_200);
    expect(lune.gallery).toEqual(['https://x/1.jpg', 'https://x/2.jpg', 'https://x/p.jpg']);
    const orphan = g.find((m) => m.name === 'Pièce sans modèle')!;
    expect(orphan.variants[0]!.available.map((p) => p.ref)).toEqual(['OLD-1']);
  });

  it('modèle épuisé en fin de liste', () => {
    const g = groupCatalog(payload, ['ECL-26-0001']);
    expect(g.at(-1)!.id).toBe('m2');
    expect(g.at(-1)!.soldOut).toBe(true);
    expect(g.at(-1)!.minPriceCents).toBe(54_000);
    expect(priceRange(g)).toEqual({ min: 1_000, max: 4_200 });
    expect(priceRange(groupCatalog(payload, payload.pieces.map((p) => p.ref)))).toBeNull();
  });

  it('déclinaison inconnue : première du modèle', () => {
    const p = buildCatalogPayload(input({ pieces: [{ ref: 'Z', label: 'Z', pricePublicCents: 5, modelId: 'm1', variantId: 'v1' }] }));
    p.pieces[0]!.variantId = 'nope';
    const g = groupCatalog(p, []);
    expect(g[0]!.variants[0]!.id).toBe('v1');
  });

  it('pièce dont la déclinaison manque au contenu publié', () => {
    const p = buildCatalogPayload(input());
    p.models[1]!.variants = [];
    const g = groupCatalog(p, []);
    const ecl = g.find((m) => m.id === 'm2')!;
    expect(ecl.variants[0]!.label).toBe('Éclat — T52');
  });
});

describe('vue, libellés', () => {
  it('vue automatique à 60 %', () => {
    expect(autoView([])).toBe('table');
    expect(autoView([{ gallery: ['a'] }, { gallery: ['b'] }, { gallery: [] }])).toBe('cards');
    expect(autoView([{ gallery: ['a'] }, { gallery: [] }, { gallery: [] }])).toBe('table');
  });

  it('métal, catégorie, détails, monogramme', () => {
    expect(metalLabel('ag', 925)).toBe('Argent 925');
    expect(metalLabel('brass', 0)).toBe('Laiton');
    expect(metalLabel('brass', 925)).toBe('Laiton');
    expect(metalLabel()).toBe('');
    expect(metalLabel('ti')).toBe('ti');
    expect(categoryLabel('boucles')).toBe('Boucles d’oreilles');
    expect(categoryLabel('bague', true)).toBe('Bagues');
    expect(categoryLabel('inconnue')).toBe('inconnue');
    expect(categoryLabel()).toBe('');
    expect(variantDetails({ id: 'v', label: 'Laiton doré — 16 cm', size: '16 cm', metal: 'brass', finish: 'doré', pricePublicCents: 1 })).toEqual(['Laiton']);
    expect(variantDetails({ id: 'v', label: 'Or jaune', size: '52', metal: 'au', fineness: 750, finish: 'serti', pricePublicCents: 1 })).toEqual(['52', 'Or 750', 'serti']);
    expect(monogram('Atelier des Lices')).toBe('AL');
    expect(monogram('Jo')).toBe('J');
    expect(monogram('Maison de la Belle Ouvrage')).toBe('MO');
  });
});

describe('compatibilité v1', () => {
  it('une fiche par libellé', () => {
    const v1: PortalPayloadV1 = {
      v: 1, workshop: 'W', shop: 'S', number: 'D-1', startDate: '2026-01-01', dueDate: '2026-04-01', publishedAt: '2026-01-01T00:00:00Z', status: 'active', cancelHours: 24,
      pieces: [{ ref: 'A', label: 'Bague', pricePublicCents: 100, photo: 'data:x' }, { ref: 'B', label: 'Bague', pricePublicCents: 100 }, { ref: 'C', label: 'Collier', pricePublicCents: 200 }],
      sold: [],
    };
    const p = upgradePayload(v1);
    expect(p.v).toBe(2);
    expect(p.models.map((m) => m.name)).toEqual(['Bague', 'Collier']);
    expect(p.models[0]!.photos).toEqual(['data:x']);
    expect(groupCatalog(p, ['B'])[0]!.available).toBe(1);
    expect(upgradePayload(p)).toBe(p);
  });
});

describe('pendingNotice', () => {
  const ev = [
    { at: '2026-12-15T09:10:00Z', ref: 'A', kind: 'sale_declared' as const },
    { at: '2026-12-15T09:40:00Z', ref: 'B', kind: 'sale_declared' as const },
  ];
  it('premier e-mail tout de suite', () => {
    expect(pendingNotice(ev, null, NOW)).toEqual({ send: true, items: ev });
  });
  it('au plus un par heure', () => {
    const r = pendingNotice(ev, '2026-12-15T09:20:00Z', NOW);
    expect(r.items.map((e) => e.ref)).toEqual(['B']);
    expect(r.send).toBe(false);
    expect(pendingNotice(ev, '2026-12-15T08:59:00Z', NOW).send).toBe(true);
    expect(pendingNotice(ev, '2026-12-15T09:50:00Z', NOW)).toEqual({ send: false, items: [] });
  });
});

describe('readableAccent', () => {
  it('garde une couleur foncée, remplace une claire ou invalide', async () => {
    const { readableAccent } = await import('../src');
    expect(readableAccent('#1F4E79')).toBe('#1f4e79');
    expect(readableAccent('#f5f0e0')).toBe('#7a2433');
    expect(readableAccent('rouge', '#000000')).toBe('#000000');
    expect(readableAccent(undefined)).toBe('#7a2433');
  });
});
