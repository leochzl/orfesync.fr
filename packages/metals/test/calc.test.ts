import { describe, expect, it } from 'vitest';
import {
  batchCost,
  buyBackPriceCents,
  computePrice,
  fineWeightMg,
  meltResult,
  priceAlert,
  priceFor,
  round1,
  roundPublicPrice,
  valueAtMarketCents,
  type MetalLot,
  type MetalPrice,
  type PricingSettings,
} from '../src';

const or750 = (weightMg: number): MetalLot => ({ metal: 'au', fineness: 750, weightMg });
const argent925 = (weightMg: number): MetalLot => ({ metal: 'ag', fineness: 925, weightMg });

describe('poids fin', () => {
  it('calcule le métal pur contenu dans un lot', () => {
    expect(fineWeightMg(12_000, 750)).toBe(9_000);
    expect(fineWeightMg(38_000, 925)).toBe(35_150);
  });

  it('arrondit au milligramme', () => {
    expect(fineWeightMg(1_001, 925)).toBe(926); // 925,925
    expect(fineWeightMg(1_000, 0)).toBe(0);
  });

  it('arrondit une décimale', () => {
    expect(round1(3.04)).toBe(3);
    expect(round1(3.06)).toBe(3.1);
  });
});

describe('valeur au cours', () => {
  const cours: MetalPrice[] = [
    { metal: 'au', date: '2026-12-01', pricePerGramCents: 9_000, source: 'test' },
    { metal: 'au', date: '2026-12-09', pricePerGramCents: 9_500, source: 'test' },
    { metal: 'au', date: '2026-11-15', pricePerGramCents: 8_800, source: 'test' },
    { metal: 'ag', date: '2026-12-09', pricePerGramCents: 120, source: 'test' },
  ];

  it('retient le cours le plus récent de la liste', () => {
    expect(priceFor(cours, 'au')).toBe(9_500);
    expect(priceFor(cours, 'pt')).toBeUndefined();
  });

  it('valorise 12 g d’or 750 au cours du jour (9 g fin × 95 €)', () => {
    expect(valueAtMarketCents(or750(12_000), cours)).toBe(85_500);
  });

  it('accepte une table métal → cours', () => {
    expect(valueAtMarketCents(argent925(100_000), { ag: 120 })).toBe(11_100);
  });

  it('vaut 0 pour un métal non précieux', () => {
    expect(valueAtMarketCents({ metal: 'brass', fineness: 0, weightMg: 50_000 }, { au: 9_500 })).toBe(0);
  });

  it('vaut 0 quand le cours du métal est inconnu', () => {
    expect(valueAtMarketCents({ metal: 'pd', fineness: 950, weightMg: 1_000 }, cours)).toBe(0);
    expect(valueAtMarketCents({ metal: 'pt', fineness: 950, weightMg: 1_000 }, {})).toBe(0);
  });
});

describe('fonte', () => {
  it('calcule une perte au feu de 3 % sans alerte (seuil 3 % non dépassé)', () => {
    const r = meltResult([or750(12_000)], or750(11_640));
    expect(r).toEqual({
      inputWeightMg: 12_000,
      inputFineMg: 9_000,
      outputFineMg: 8_730,
      lossMg: 360,
      lossPct: 3,
      fineLossMg: 270,
      averageInputFineness: 750,
      warnings: [],
    });
    expect(r.warning).toBeUndefined();
  });

  it('alerte au-delà du seuil par défaut', () => {
    const r = meltResult([or750(12_000)], or750(11_600));
    expect(r.lossPct).toBe(3.3);
    expect(r.warning).toBe('loss_high');
  });

  it('respecte un seuil réglé', () => {
    expect(meltResult([or750(12_000)], or750(11_600), { maxLossPct: 5 }).warning).toBeUndefined();
    expect(meltResult([or750(12_000)], or750(11_800), { maxLossPct: 1 }).warning).toBe('loss_high');
  });

  it('calcule le titre moyen pondéré de plusieurs entrées', () => {
    const r = meltResult([argent925(10_000), { metal: 'ag', fineness: 800, weightMg: 5_000 }], {
      metal: 'ag',
      fineness: 880,
      weightMg: 14_700,
    });
    expect(r.inputWeightMg).toBe(15_000);
    expect(r.inputFineMg).toBe(13_250);
    expect(r.averageInputFineness).toBe(883);
    expect(r.lossMg).toBe(300);
    expect(r.lossPct).toBe(2);
    expect(r.outputFineMg).toBe(12_936);
    expect(r.fineLossMg).toBe(314);
    expect(r.warning).toBeUndefined();
  });

  it('signale un mélange de métaux différents', () => {
    const r = meltResult([or750(5_000), argent925(5_000)], or750(9_900));
    expect(r.warning).toBe('mixed_metals');
    expect(r.warnings).toContain('mixed_metals');
  });

  it('signale une sortie dans un autre métal que les entrées', () => {
    expect(meltResult([or750(5_000)], { metal: 'ag', fineness: 925, weightMg: 4_900 }).warning).toBe(
      'mixed_metals',
    );
  });

  it('signale un titre obtenu supérieur au titre moyen des entrées', () => {
    const r = meltResult([or750(10_000)], { metal: 'au', fineness: 760, weightMg: 9_900 });
    expect(r.warning).toBe('fineness_gain');
  });

  it('signale une sortie plus lourde que les entrées (perte négative)', () => {
    const r = meltResult([or750(10_000)], or750(10_200));
    expect(r.lossMg).toBe(-200);
    expect(r.lossPct).toBe(-2);
    expect(r.warning).toBe('weight_gain');
  });

  it('cumule les avertissements par ordre de priorité', () => {
    const r = meltResult([or750(10_000), argent925(1_000)], { metal: 'au', fineness: 999, weightMg: 5_000 });
    expect(r.warnings).toEqual(['mixed_metals', 'fineness_gain', 'loss_high']);
    expect(r.warning).toBe('mixed_metals');
  });

  it('tolère des entrées de poids nul', () => {
    const r = meltResult([or750(0)], or750(0));
    expect(r.lossPct).toBe(0);
    expect(r.averageInputFineness).toBe(0);
    expect(r.warning).toBe('fineness_gain');
  });

  it('refuse une fonte sans entrée', () => {
    expect(() => meltResult([], or750(1_000))).toThrow(/au moins une entrée/);
  });
});

describe('coût de revient d’un lot', () => {
  it('calcule le lot de 6 « triples liens » (38 g d’argent, fermoirs, emballage, 3 h)', () => {
    const r = batchCost({
      lines: [
        { kind: 'metal', weightMg: 38_000, costPerGramCents: 120 },
        { kind: 'unit', qty: 6, unitCostCents: 250 },
        { kind: 'unit', qty: 6, unitCostCents: 80 },
        { kind: 'flat', amountCents: 300 },
      ],
      laborMinutes: 180,
      hourlyRateCents: 3_500,
      units: 6,
    });
    expect(r).toEqual({
      materialCents: 4_560,
      supplyCents: 1_980,
      flatCents: 300,
      laborCents: 10_500,
      totalCents: 17_340,
      perUnitCents: 2_890,
    });
  });

  it('arrondit chaque poste au centime et le coût unitaire', () => {
    const r = batchCost({
      lines: [
        { kind: 'metal', weightMg: 1_234, costPerGramCents: 95 }, // 117,23
        { kind: 'metal', weightMg: 1_000, costPerGramCents: 1 }, // 1
      ],
      laborMinutes: 7,
      hourlyRateCents: 3_000, // 350
      units: 3,
    });
    expect(r.materialCents).toBe(118);
    expect(r.laborCents).toBe(350);
    expect(r.totalCents).toBe(468);
    expect(r.perUnitCents).toBe(156);
  });

  it('accepte un lot sans ligne ni temps', () => {
    expect(batchCost({ lines: [], laborMinutes: 0, hourlyRateCents: 3_000, units: 1 }).totalCents).toBe(0);
  });

  it('refuse un nombre de pièces invalide', () => {
    for (const units of [0, -1, 1.5, Number.NaN]) {
      expect(() => batchCost({ lines: [], laborMinutes: 0, hourlyRateCents: 0, units })).toThrow(
        /entier ≥ 1/,
      );
    }
  });

  it('refuse un temps négatif', () => {
    expect(() => batchCost({ lines: [], laborMinutes: -5, hourlyRateCents: 0, units: 1 })).toThrow(/négatif/);
  });
});

describe('prix calculé', () => {
  const reglages = (rounding: PricingSettings['rounding']): PricingSettings => ({
    hourlyRateCents: 3_500,
    coefPro: 2,
    coefPublic: 2.5,
    rounding,
  });

  it('applique les coefficients pro et public', () => {
    expect(computePrice(2_890, reglages('none'))).toEqual({ proCents: 5_780, publicCents: 7_225 });
  });

  it('arrondit le public à l’euro supérieur', () => {
    expect(computePrice(2_890, reglages('euro')).publicCents).toBe(7_300);
    expect(roundPublicPrice(4_300, 'euro')).toBe(4_300);
  });

  it('arrondit le public au multiple de 5 € supérieur', () => {
    expect(computePrice(2_890, reglages('five')).publicCents).toBe(7_500);
    expect(roundPublicPrice(4_500, 'five')).toBe(4_500);
    expect(roundPublicPrice(4_501, 'five')).toBe(5_000);
  });

  it('arrondit le public au prochain montant en …9 €', () => {
    expect(computePrice(2_890, reglages('nine')).publicCents).toBe(7_900);
    expect(roundPublicPrice(4_320, 'nine')).toBe(4_900);
    expect(roundPublicPrice(4_900, 'nine')).toBe(4_900);
    expect(roundPublicPrice(4_901, 'nine')).toBe(5_900);
    expect(roundPublicPrice(150, 'nine')).toBe(900);
  });

  it('n’arrondit jamais le prix pro', () => {
    expect(computePrice(1_001, reglages('nine')).proCents).toBe(2_002);
  });

  it('laisse un prix nul tel quel', () => {
    expect(computePrice(0, reglages('nine'))).toEqual({ proCents: 0, publicCents: 0 });
  });
});

describe('prix de rachat à un particulier', () => {
  it('propose poids fin × cours × taux (12 g d’or 750 à 95 €/g fin, 80 %)', () => {
    expect(buyBackPriceCents(or750(12_000), 9_500, 80)).toBe(68_400);
  });

  it('arrondit au centime', () => {
    expect(buyBackPriceCents(argent925(10_000), 121, 70)).toBe(783); // 9,25 g × 1,21 € × 0,7 = 7,83475
  });

  it('vaut 0 pour un métal non précieux', () => {
    expect(buyBackPriceCents({ metal: 'copper', fineness: 0, weightMg: 10_000 }, 100, 80)).toBe(0);
  });

  it('refuse un taux négatif', () => {
    expect(() => buyBackPriceCents(or750(1_000), 9_500, -1)).toThrow(/négatif/);
  });
});

describe('alerte prix trop bas', () => {
  it('signale un prix public sous le prix calculé au-delà de la tolérance', () => {
    expect(priceAlert(7_000, 7_900)).toEqual({ gapCents: 900, gapPct: 11.4 });
  });

  it('tolère un petit écart (5 % par défaut)', () => {
    expect(priceAlert(7_600, 7_900)).toBeNull();
    expect(priceAlert(7_505, 7_900)).toBeNull(); // exactement 5 %
  });

  it('ne dit rien si le prix actuel est égal ou supérieur', () => {
    expect(priceAlert(7_900, 7_900)).toBeNull();
    expect(priceAlert(8_500, 7_900)).toBeNull();
  });

  it('accepte une tolérance réglée', () => {
    expect(priceAlert(7_899, 7_900, 0)).toEqual({ gapCents: 1, gapPct: 0 });
    expect(priceAlert(7_000, 7_900, 15)).toBeNull();
  });

  it('ignore un prix calculé nul', () => {
    expect(priceAlert(0, 0)).toBeNull();
  });
});
