import { describe, expect, it } from 'vitest';
import { THRESHOLD_PARAMS, thresholdParamsFor, thresholdStatus } from '../src';

const euros = (n: number): number => n * 100;
const level = (s: ReturnType<typeof thresholdStatus>, code: string) => s.checks.find((c) => c.code === code)?.level;

describe('plafonds micro et franchise de TVA', () => {
  it('ne signale rien sous les seuils', () => {
    const s = thresholdStatus(euros(20_000), euros(5_000), 2026);
    expect(s.alerts).toEqual([]);
    expect(s.paramsFromYear).toBe(2025);
    expect(s.checks).toHaveLength(4);
  });

  it('alerte à 80 % du plafond micro et au dépassement du seuil majoré de TVA', () => {
    const s = thresholdStatus(euros(150_000), euros(10_000), 2026);
    expect(level(s, 'micro_total')).toBe('near');
    expect(level(s, 'micro_services')).toBe('ok');
    expect(level(s, 'vat_total')).toBe('exceeded_major');
    expect(level(s, 'vat_services')).toBe('ok');
    const micro = s.checks.find((c) => c.code === 'micro_total')!;
    expect(micro.ratioPct).toBe(84);
    expect(micro.message).toContain('84 %');
    expect(s.alerts.map((a) => a.code)).toEqual(['micro_total', 'vat_total']);
  });

  it('compte ventes + prestations pour le seuil de TVA (activité mixte)', () => {
    // 60 000 € de ventes + 26 000 € de prestations = 86 000 € > 85 000 €, mais prestations seules sous 37 500 €
    const s = thresholdStatus(euros(60_000), euros(26_000), 2026);
    const vat = s.checks.find((c) => c.code === 'vat_total')!;
    expect(vat.level).toBe('exceeded');
    expect(vat.majorLimitCents).toBe(euros(93_500));
    expect(vat.message).toContain('1er janvier 2027');
    expect(level(s, 'vat_services')).toBe('ok');
  });

  it('applique le plafond propre aux prestations', () => {
    const s = thresholdStatus(euros(5_000), euros(70_000), 2026);
    expect(level(s, 'micro_services')).toBe('near');
    expect(level(s, 'vat_services')).toBe('exceeded_major');
    const s2 = thresholdStatus(0, euros(80_000), 2026);
    expect(level(s2, 'micro_services')).toBe('exceeded');
    expect(level(s2, 'micro_total')).toBe('ok');
    expect(s2.checks.find((c) => c.code === 'micro_services')!.message).toContain('deux années');
  });

  it('utilise les seuils datés de l\'année et avertit au-delà des valeurs connues', () => {
    expect(thresholdParamsFor(2024).vatSalesBaseCents).toBe(euros(91_900));
    expect(thresholdParamsFor(2026).vatSalesBaseCents).toBe(euros(85_000));
    expect(thresholdParamsFor(2010)).toBe(THRESHOLD_PARAMS[0]);
    expect(thresholdStatus(0, 0, 2027).warnings.some((w) => w.includes('2027'))).toBe(true);
    expect(thresholdStatus(0, 0, 2026, { creationYear: 2026 }).warnings.some((w) => w.includes('création'))).toBe(true);
  });
});
