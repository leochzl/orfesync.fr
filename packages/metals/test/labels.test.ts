import { describe, expect, it } from 'vitest';
import {
  FINENESS_PRESETS,
  GOLD_CARATS,
  METAL_LABEL,
  NBSP,
  PRECIOUS_METALS,
  finenessLabel,
  formatFineness,
  isPrecious,
} from '../src';

describe('métaux précieux', () => {
  it('liste or, argent, platine, palladium', () => {
    expect(PRECIOUS_METALS).toEqual(['au', 'ag', 'pt', 'pd']);
  });

  it('reconnaît les métaux précieux', () => {
    for (const m of PRECIOUS_METALS) expect(isPrecious(m)).toBe(true);
  });

  it('écarte les métaux de fantaisie et les valeurs absentes', () => {
    expect(isPrecious('brass')).toBe(false);
    expect(isPrecious('steel')).toBe(false);
    expect(isPrecious('copper')).toBe(false);
    expect(isPrecious('other')).toBe(false);
    expect(isPrecious(undefined)).toBe(false);
    expect(isPrecious(null)).toBe(false);
  });
});

describe('libellés', () => {
  it('nomme chaque métal en français', () => {
    expect(METAL_LABEL).toEqual({
      au: 'Or',
      ag: 'Argent',
      pt: 'Platine',
      pd: 'Palladium',
      brass: 'Laiton',
      steel: 'Acier inoxydable',
      copper: 'Cuivre',
      other: 'Autre',
    });
  });

  it('propose les titres usuels par métal', () => {
    expect(FINENESS_PRESETS.au).toEqual([999, 916, 750, 585, 375]);
    expect(FINENESS_PRESETS.ag).toEqual([999, 925, 800]);
    expect(FINENESS_PRESETS.pt).toEqual([950, 900]);
    expect(FINENESS_PRESETS.pd).toEqual([950, 500]);
    expect(FINENESS_PRESETS.brass).toEqual([]);
  });

  it('associe chaque titre d’or usuel à ses carats', () => {
    expect(GOLD_CARATS).toEqual({ 999: 24, 916: 22, 750: 18, 585: 14, 375: 9 });
  });

  it('formate un titre en millièmes', () => {
    expect(formatFineness(925)).toBe(`925${NBSP}‰`);
  });

  it('affiche les carats pour l’or', () => {
    expect(finenessLabel('au', 750)).toBe(`Or 750${NBSP}‰ (18${NBSP}ct)`);
    expect(finenessLabel('au', 999)).toBe(`Or 999${NBSP}‰ (24${NBSP}ct)`);
    expect(finenessLabel('au', 375)).toBe(`Or 375${NBSP}‰ (9${NBSP}ct)`);
  });

  it('n’invente pas de carats pour un titre d’or inhabituel', () => {
    expect(finenessLabel('au', 800)).toBe(`Or 800${NBSP}‰`);
  });

  it('n’affiche pas de carats pour l’argent ou le platine', () => {
    expect(finenessLabel('ag', 925)).toBe(`Argent 925${NBSP}‰`);
    expect(finenessLabel('pt', 950)).toBe(`Platine 950${NBSP}‰`);
  });

  it('se limite au nom pour un métal non précieux ou sans titre', () => {
    expect(finenessLabel('brass', 0)).toBe('Laiton');
    expect(finenessLabel('steel')).toBe('Acier inoxydable');
    expect(finenessLabel('ag', null)).toBe('Argent');
  });
});
