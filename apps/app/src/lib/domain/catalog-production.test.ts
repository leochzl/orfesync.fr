import { describe, expect, it } from 'vitest';
import type { Material, Model, Variant } from '@orfesync/db-local';
import { materialUnitCostCents, variantPricing } from './catalog';
import { parsePieceCode, pieceQrPayload, refPrefixFor } from './pieces';
import { batchSummary, chosenPrice, draftErrors, emptyDraft, suggestFromBom } from './production';

const base = { createdAt: '', updatedAt: '', hlc: '', deviceId: '' };
const silver = { ...base, id: 'ag', kind: 'metal', name: 'Argent 925 fil', metal: 'ag', fineness: 925, unit: 'mg', defaultUnitCostCents: 120 } as Material;
const clasp = { ...base, id: 'cl', kind: 'supply', name: 'Fermoir', unit: 'piece', defaultUnitCostCents: 80 } as Material;
const materials = new Map([[silver.id, silver], [clasp.id, clasp]]);
const model = { ...base, id: 'm', name: 'Triple lien', category: 'bracelet', photoBlobIds: [], published: false, bom: [{ materialId: 'ag', qty: 6000 }, { materialId: 'cl', qty: 1 }], laborMinutes: 30 } as Model;
const v52 = { ...base, id: 'v52', modelId: 'm', label: 'T52', pricePublicCents: 0, priceProCents: 0, priceMode: 'computed' } as Variant;
const v58 = { ...base, id: 'v58', modelId: 'm', label: 'T58', pricePublicCents: 9000, priceProCents: 4000, priceMode: 'manual', bom: [{ materialId: 'ag', qty: 7000 }, { materialId: 'cl', qty: 1 }] } as Variant;
const variants = new Map([[v52.id, v52], [v58.id, v58]]);
const pricing = { hourlyRateCents: 3000, coefPro: 2, coefPublic: 2.5, rounding: 'euro' as const };

describe('codes de pièce', () => {
  it('lit ofs:p:REF, la référence brute et une adresse', () => {
    expect(parsePieceCode(pieceQrPayload('TL-26A-0001'))).toBe('TL-26A-0001');
    expect(parsePieceCode('  tl-26a-0001 ')).toBe('TL-26A-0001');
    expect(parsePieceCode('https://exemple.fr/p/TL-26A-0001?x=1')).toBe('TL-26A-0001');
    expect(parsePieceCode('   ')).toBeNull();
  });
  it('déduit un préfixe du nom du modèle', () => {
    expect(refPrefixFor({ name: 'Triple lien' })).toBe('TL');
    expect(refPrefixFor({ name: 'Éclat' })).toBe('ECL');
    expect(refPrefixFor({ name: 'X', refPrefix: 'abc' })).toBe('ABC');
    expect(refPrefixFor(undefined)).toBe('P');
  });
});

describe('prix calculé', () => {
  it('prend le cours du jour pour un métal précieux, sinon le coût par défaut', () => {
    expect(materialUnitCostCents(silver, { ag: 100 })).toBe(93); // 100 × 925 ‰
    expect(materialUnitCostCents(silver, [])).toBe(120);
    expect(materialUnitCostCents(clasp, { ag: 100 })).toBe(80);
  });
  it('coût de revient et alerte de prix d’une déclinaison', () => {
    const p = variantPricing(model, v58, materials, [], pricing);
    // 7 g × 1,20 € + 0,80 € + 30 min × 30 €/h = 8,40 + 0,80 + 15 = 24,20 €
    expect(p.costCents).toBe(2420);
    expect(p.proCents).toBe(4840);
    expect(p.publicCents).toBe(6100); // 60,50 € arrondi à l'euro supérieur
    expect(p.alert).toBeNull(); // 90 € ≥ 61 €
    expect(variantPricing(model, { ...v58, pricePublicCents: 5000 }, materials, [], pricing).alert).toEqual({ gapCents: 1100, gapPct: 18 });
  });
});

describe('lot de fabrication', () => {
  it('suggère matière et temps d’après les nomenclatures', () => {
    const s = suggestFromBom(model, [{ variantId: 'v52', qty: 2 }, { variantId: 'v58', qty: 1 }], variants, materials, []);
    expect(s.laborMinutes).toBe(90);
    expect(s.materials).toEqual([
      { materialId: 'ag', qty: 19000, costPerUnitCents: 120 },
      { materialId: 'cl', qty: 3, costPerUnitCents: 80 },
    ]);
  });
  it('coût par pièce = total du lot / nombre de pièces', () => {
    const d = { ...emptyDraft('m'), lines: [{ variantId: 'v52', qty: 4 }, { variantId: 'v58', qty: 2 }], materials: [{ materialId: 'ag', qty: 38000, costPerUnitCents: 120 }, { materialId: 'cl', qty: 6, costPerUnitCents: 80 }], laborMinutes: 180, extraCostsCents: 600 };
    const s = batchSummary(d, variants, materials, pricing);
    expect(s.units).toBe(6);
    // 45,60 + 4,80 + 6,00 + 90,00 = 146,40 € → 24,40 € / pièce
    expect(s.cost?.totalCents).toBe(14640);
    expect(s.cost?.perUnitCents).toBe(2440);
    expect(chosenPrice(d, s.perVariant[0]!, v52)).toBe('computed');
    expect(chosenPrice(d, s.perVariant[1]!, v58)).toBe('current');
    expect(draftErrors(d, s.units)).toEqual([]);
    expect(draftErrors(emptyDraft(), 0)).toHaveLength(2);
  });
});
