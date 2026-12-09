import type { MovementNature } from '@orfesync/stock';
import { describe, expect, it } from 'vitest';
import {
  GENESIS_HASH,
  REGISTRY_PARAMS_2026,
  appendEntry,
  checkIndividualPurchase,
  computeEntryHash,
  draftFromMovement,
  fineWeightMg,
  mergeSeries,
  paramsAt,
  purgeable,
  registryDirection,
  reversalDraft,
  reversedIds,
  totalsByMetal,
  verifyChain,
  type RegistryDraft,
  type RegistryEntry,
  type RegistryParams,
} from '../src';
import { anonyme, fournisseur, garantie, mvt, particuliere } from './fixtures';

const P = REGISTRY_PARAMS_2026;

function draft(over: Partial<RegistryDraft> = {}): RegistryDraft {
  return {
    at: '2026-03-01T10:00:00.000Z',
    direction: 'in',
    nature: 'purchase',
    movementId: 'm',
    designation: 'Fil argent 925, 1 mm',
    metal: 'ag',
    fineness: 925,
    weightMg: 10_000,
    counterparty: fournisseur,
    ...over,
  };
}

/** Construit une série chaînée à partir de brouillons. */
function chain(series: string, drafts: RegistryDraft[], existing: RegistryEntry[] = []): RegistryEntry[] {
  const all = [...existing];
  drafts.forEach((d, i) => all.push(appendEntry(all, d, { id: `${series}${i + 1}`, series })));
  return all;
}

describe('paramètres datés', () => {
  it('valeurs provisoires 2026', () => {
    expect(P).toMatchObject({
      effectiveFrom: '2026-01-01',
      retentionYears: 6,
      individualCashLimitCents: null,
      consignmentInRegistry: false,
      minWeightMg: 0,
      metalsInScope: ['au', 'ag', 'pt', 'pd'],
    });
  });
  it('paramsAt choisit la dernière version en vigueur', () => {
    const v2027: RegistryParams = { ...P, effectiveFrom: '2027-07-01', retentionYears: 10 };
    const hist = [v2027, P];
    expect(paramsAt('2026-06-01', hist).retentionYears).toBe(6);
    expect(paramsAt('2027-07-01T08:00:00Z', hist).retentionYears).toBe(10);
    expect(paramsAt('2025-01-01', hist)).toBe(P); // avant la première : la première
    expect(paramsAt('2026-12-09')).toBe(P);
    expect(() => paramsAt('2026-01-01', [])).toThrow();
  });
});

describe('registryDirection', () => {
  const cases: [MovementNature, 'in' | 'out' | null][] = [
    ['purchase', 'in'],
    ['purchase_individual', 'in'],
    ['client_material_in', 'in'],
    ['assay_in', 'in'],
    ['return', 'in'],
    ['client_material_out', 'out'],
    ['assay_out', 'out'],
    ['sale', 'out'],
    ['melt_in', null],
    ['melt_out', null],
    ['melt_loss', null],
    ['consumption', null],
    ['production', null],
    ['adjustment', null],
    ['transfer', null],
  ];
  it.each(cases)('%s → %s', (nature, dir) => {
    expect(registryDirection(nature, P)).toBe(dir);
  });
  it('transfert : jamais au livre par défaut, même vers une boutique', () => {
    expect(registryDirection('transfer', P, { toShop: true })).toBeNull();
  });
  it('transfert de dépôt-vente si le paramètre est activé', () => {
    const p = { ...P, consignmentInRegistry: true };
    expect(registryDirection('transfer', p, { toShop: true })).toBe('out');
    expect(registryDirection('transfer', p, { fromShop: true })).toBe('in');
    expect(registryDirection('transfer', p, { toShop: true, fromShop: true })).toBeNull();
    expect(registryDirection('transfer', p, {})).toBeNull();
    expect(registryDirection('transfer', p)).toBeNull();
  });
});

describe('draftFromMovement', () => {
  it('achat fournisseur → écriture d’entrée avec prix, paiement et document', () => {
    const m = mvt({ totalPriceCents: 12_000, payment: { method: 'transfer' } });
    const d = draftFromMovement(m, { designation: 'Fil argent 925', counterparty: fournisseur, docRef: 'FA-12' }, P);
    expect(d).toEqual({
      at: m.at,
      direction: 'in',
      nature: 'purchase',
      movementId: m.id,
      designation: 'Fil argent 925',
      metal: 'ag',
      fineness: 925,
      weightMg: 10_000,
      counterparty: fournisseur,
      priceCents: 12_000,
      payment: 'transfer',
      docRef: 'FA-12',
    });
  });
  it('la contrepartie est copiée (instantané figé)', () => {
    const cp = structuredClone(particuliere);
    const d = draftFromMovement(mvt({ nature: 'purchase_individual', metal: 'au', fineness: 750 }), { designation: 'Vieux bijoux', counterparty: cp }, P)!;
    cp.name = 'Modifié';
    cp.idDocument!.number = 'AUTRE';
    expect(d.counterparty.name).toBe('Claire Exemple');
    expect(d.counterparty.idDocument?.number).toBe('X12345678');
  });
  it('vente → sortie, avec poinçons', () => {
    const d = draftFromMovement(mvt({ nature: 'sale', metal: 'au', fineness: 750, weightMg: 3_200 }), { designation: 'Bague', counterparty: anonyme, hallmarks: 'tête d’aigle' }, P);
    expect(d?.direction).toBe('out');
    expect(d?.hallmarks).toBe('tête d’aigle');
  });
  it('null hors périmètre : laiton, sans métal, sans titre, sans poids, nature interne', () => {
    const ctx = { designation: 'x', counterparty: fournisseur };
    expect(draftFromMovement(mvt({ metal: 'brass' }), ctx, P)).toBeNull();
    expect(draftFromMovement(mvt({ metal: undefined }), ctx, P)).toBeNull();
    expect(draftFromMovement(mvt({ fineness: undefined }), ctx, P)).toBeNull();
    expect(draftFromMovement(mvt({ weightMg: undefined }), ctx, P)).toBeNull();
    expect(draftFromMovement(mvt({ nature: 'melt_in' }), ctx, P)).toBeNull();
    expect(draftFromMovement(mvt({ nature: 'transfer' }), ctx, P)).toBeNull();
  });
  it('poids minimal paramétrable', () => {
    const ctx = { designation: 'x', counterparty: fournisseur };
    const p = { ...P, minWeightMg: 1_000 };
    expect(draftFromMovement(mvt({ weightMg: 999 }), ctx, p)).toBeNull();
    expect(draftFromMovement(mvt({ weightMg: 1_000 }), ctx, p)).not.toBeNull();
  });
  it('achat à un particulier sans pièce d’identité → erreur explicite', () => {
    const m = mvt({ nature: 'purchase_individual', metal: 'au', fineness: 750 });
    const sansPiece = { kind: 'individual' as const, name: 'Claire Exemple' };
    expect(() => draftFromMovement(m, { designation: 'x', counterparty: sansPiece }, P)).toThrow(/pièce d'identité/);
    const pieceVide = { ...sansPiece, idDocument: { type: 'CNI', number: '  ' } };
    expect(() => draftFromMovement(m, { designation: 'x', counterparty: pieceVide }, P)).toThrow(/pièce d'identité/);
  });
  it('achat à un particulier hors périmètre (laiton) : pas d’erreur, pas d’écriture', () => {
    const m = mvt({ nature: 'purchase_individual', metal: 'brass' });
    expect(draftFromMovement(m, { designation: 'x', counterparty: anonyme }, P)).toBeNull();
  });
  it('transfert vers boutique si consignmentInRegistry', () => {
    const p = { ...P, consignmentInRegistry: true };
    const d = draftFromMovement(mvt({ nature: 'transfer' }), { designation: 'Collier', counterparty: { kind: 'shop', name: 'Boutique' }, transfer: { toShop: true } }, p);
    expect(d?.direction).toBe('out');
  });
  it('contre-mouvement : sens inversé et lien vers l’écriture annulée', () => {
    const d = draftFromMovement(mvt({ reverses: 'm0' }), { designation: 'x', counterparty: fournisseur, reversesEntryId: 'A1' }, P);
    expect(d?.direction).toBe('out');
    expect(d?.reverses).toBe('A1');
  });
  it('envoi et retour de garantie', () => {
    const ctx = { designation: 'Bagues', counterparty: garantie };
    expect(draftFromMovement(mvt({ nature: 'assay_out' }), ctx, P)?.direction).toBe('out');
    expect(draftFromMovement(mvt({ nature: 'assay_in' }), ctx, P)?.direction).toBe('in');
  });
});

describe('appendEntry et chaînage', () => {
  it('première écriture : seq 1, prevHash = 64 zéros, empreinte calculée', () => {
    const e = appendEntry([], draft(), { id: 'A1', series: 'A' });
    expect(e.seq).toBe(1);
    expect(e.prevHash).toBe(GENESIS_HASH);
    expect(e.prevHash).toHaveLength(64);
    expect(e.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(e.hash).toBe(computeEntryHash(e));
  });
  it('écritures suivantes chaînées ; les autres séries sont ignorées', () => {
    const a = chain('A', [draft(), draft()]);
    const b = appendEntry(a, draft(), { id: 'B1', series: 'B' });
    expect(b.seq).toBe(1);
    expect(b.prevHash).toBe(GENESIS_HASH);
    const a3 = appendEntry([...a, b], draft(), { id: 'A3', series: 'A' });
    expect(a3.seq).toBe(3);
    expect(a3.prevHash).toBe(a[1]!.hash);
  });
  it('n’inclut pas de clés undefined (empreinte stable)', () => {
    const e = appendEntry([], draft({ docRef: undefined }), { id: 'A1', series: 'A' });
    expect('docRef' in e).toBe(false);
  });
  it('refuse les unités non entières, un titre > 1000, une désignation vide, un id déjà pris', () => {
    expect(() => appendEntry([], draft({ weightMg: 1.5 }), { id: 'x', series: 'A' })).toThrow(/weightMg/);
    expect(() => appendEntry([], draft({ priceCents: -1 }), { id: 'x', series: 'A' })).toThrow(/priceCents/);
    expect(() => appendEntry([], draft({ fineness: 1001 }), { id: 'x', series: 'A' })).toThrow(/titre/);
    expect(() => appendEntry([], draft({ designation: ' ' }), { id: 'x', series: 'A' })).toThrow(/désignation/);
    const a = chain('A', [draft()]);
    expect(() => appendEntry(a, draft(), { id: 'A1', series: 'A' })).toThrow(/déjà/);
  });
});

describe('verifyChain', () => {
  const two = () => [...chain('A', [draft(), draft({ weightMg: 5_000 }), draft()]), ...chain('B', [draft(), draft()])];

  it('registre vide ou intact → ok', () => {
    expect(verifyChain([])).toEqual({ ok: true });
    expect(verifyChain(two())).toEqual({ ok: true });
    expect(verifyChain([...two()].reverse())).toEqual({ ok: true }); // l'ordre d'entrée n'importe pas
  });
  it('altération d’un champ → hash', () => {
    const r = two();
    r[1] = { ...r[1]!, weightMg: 4_000 };
    expect(verifyChain(r)).toEqual({ ok: false, series: 'A', seq: 2, reason: 'hash' });
  });
  it('altération de la contrepartie (objet imbriqué) → hash', () => {
    const r = two();
    r[3] = { ...r[3]!, counterparty: { ...r[3]!.counterparty, name: 'Autre' } };
    expect(verifyChain(r)).toEqual({ ok: false, series: 'B', seq: 1, reason: 'hash' });
  });
  it('écriture réécrite avec empreinte recalculée → link sur la suivante', () => {
    const r = two();
    const forged = { ...r[1]!, weightMg: 1 };
    r[1] = { ...forged, hash: computeEntryHash(forged) };
    expect(verifyChain(r)).toEqual({ ok: false, series: 'A', seq: 3, reason: 'link' });
  });
  it('première écriture sans genèse → link', () => {
    const e = { ...appendEntry([], draft(), { id: 'A1', series: 'A' }), prevHash: '' };
    expect(verifyChain([{ ...e, hash: computeEntryHash(e) }])).toEqual({ ok: false, series: 'A', seq: 1, reason: 'link' });
  });
  it('écriture supprimée → sequence', () => {
    const r = two().filter((e) => e.id !== 'A2');
    expect(verifyChain(r)).toEqual({ ok: false, series: 'A', seq: 3, reason: 'sequence' });
  });
  it('doublon de seq ou série ne commençant pas à 1 → sequence', () => {
    const r = two();
    expect(verifyChain([...r, r[0]!])).toMatchObject({ ok: false, series: 'A', seq: 1, reason: 'sequence' });
    expect(verifyChain(r.filter((e) => e.id !== 'B1'))).toEqual({ ok: false, series: 'B', seq: 2, reason: 'sequence' });
  });
  it('après purge : début tronqué accepté sur option, le reste reste vérifié', () => {
    const r = two().filter((e) => e.id !== 'A1');
    expect(verifyChain(r).ok).toBe(false);
    expect(verifyChain(r, { allowTruncatedStart: true })).toEqual({ ok: true });
    const t = r.map((e) => (e.id === 'A3' ? { ...e, weightMg: 1 } : e));
    expect(verifyChain(t, { allowTruncatedStart: true })).toMatchObject({ ok: false, seq: 3, reason: 'hash' });
  });
});

describe('contre-écriture', () => {
  it('reversalDraft inverse le sens et pointe l’écriture annulée', () => {
    const [e] = chain('A', [draft({ docRef: 'FA-1' })]);
    const r = reversalDraft(e!, '2026-03-02T09:00:00Z', 'poids mal saisi');
    expect(r).toMatchObject({ direction: 'out', reverses: 'A1', at: '2026-03-02T09:00:00Z', weightMg: 10_000, docRef: 'FA-1' });
    expect(r.designation).toContain("annulation de l'écriture A-1 : poids mal saisi");
    expect('hash' in r || 'seq' in r || 'id' in r).toBe(false);
    expect(reversalDraft(e!, 'x').designation).toMatch(/A-1$/);
  });
  it('la contre-écriture et l’écriture juste restent toutes deux dans la chaîne', () => {
    const a = chain('A', [draft()]);
    const rev = appendEntry(a, reversalDraft(a[0]!, '2026-03-02T09:00:00Z'), { id: 'A2', series: 'A' });
    const fixed = appendEntry([...a, rev], draft({ weightMg: 9_000 }), { id: 'A3', series: 'A' });
    const all = [...a, rev, fixed];
    expect(verifyChain(all)).toEqual({ ok: true });
    expect(reversedIds(all)).toEqual(new Set(['A1']));
    expect(() => reversalDraft(rev, 'x')).toThrow(/déjà une contre-écriture/);
  });
});

describe('mergeSeries', () => {
  it('trie par date, puis série, puis seq', () => {
    const a = chain('A', [draft({ at: '2026-03-01T10:00:00Z' }), draft({ at: '2026-03-03T10:00:00Z' })]);
    const b = chain('B', [draft({ at: '2026-03-02T10:00:00Z' }), draft({ at: '2026-03-03T10:00:00Z' })]);
    expect(mergeSeries([...b, ...a]).map((e) => e.id)).toEqual(['A1', 'B1', 'A2', 'B2']);
  });
  it('compare les instants (fuseaux différents) ; à instant égal, série puis seq', () => {
    const a = chain('A', [draft({ at: '2026-03-01T12:00:00+02:00' }), draft({ at: '2026-03-01T10:00:00Z' })]);
    const b = chain('B', [draft({ at: '2026-03-01T11:00:00Z' })]);
    expect(mergeSeries([...b, ...a]).map((e) => e.id)).toEqual(['A1', 'A2', 'B1']);
    const c = chain('C', [draft({ at: 'invalide' }), draft({ at: 'invalide' })]);
    expect(mergeSeries([...c].reverse()).map((e) => e.id)).toEqual(['C1', 'C2']);
    const d = [...chain('D', [draft({ at: '2026-03-01T10:00:00.000Z' })]), ...chain('E', [draft({ at: '2026-03-01T10:00:00Z' })])];
    expect(mergeSeries(d).map((e) => e.id)).toEqual(['D1', 'E1']);
  });
});

describe('totalsByMetal', () => {
  it('poids et poids fin par métal et par sens, solde', () => {
    const r = chain('A', [
      draft({ metal: 'ag', fineness: 925, weightMg: 10_000 }),
      draft({ metal: 'ag', fineness: 925, weightMg: 2_000, direction: 'out', nature: 'sale' }),
      draft({ metal: 'au', fineness: 750, weightMg: 3_333 }),
    ]);
    const t = totalsByMetal(r);
    expect(t.ag).toEqual({
      in: { count: 1, weightMg: 10_000, fineWeightMg: 9_250 },
      out: { count: 1, weightMg: 2_000, fineWeightMg: 1_850 },
      net: { weightMg: 8_000, fineWeightMg: 7_400 },
    });
    expect(t.au?.in.fineWeightMg).toBe(fineWeightMg(3_333, 750));
    expect(t.au?.in.fineWeightMg).toBe(2_500);
    expect(t.pt).toBeUndefined();
  });
  it('une écriture annulée et sa contre-écriture s’annulent dans les totaux', () => {
    const a = chain('A', [draft({ weightMg: 10_000 })]);
    const rev = appendEntry(a, reversalDraft(a[0]!, '2026-03-02T00:00:00Z'), { id: 'A2', series: 'A' });
    const t = totalsByMetal([...a, rev]);
    expect(t.ag).toEqual({
      in: { count: 0, weightMg: 0, fineWeightMg: 0 },
      out: { count: 0, weightMg: 0, fineWeightMg: 0 },
      net: { weightMg: 0, fineWeightMg: 0 },
    });
  });
});

describe('checkIndividualPurchase', () => {
  it('pas d’avertissement hors espèces', () => {
    expect(checkIndividualPurchase({ amountCents: 1_000_000, method: 'transfer' }, P)).toEqual([]);
  });
  it('limite non définie + espèces → « limite légale à confirmer », non bloquant', () => {
    const w = checkIndividualPurchase({ amountCents: 5_000, method: 'cash' }, P);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ code: 'cash_limit_unknown', blocking: false });
    expect(w[0]!.message).toContain('limite légale à confirmer');
  });
  it('limite définie : bloquant au-delà, rien en deçà ou à égalité', () => {
    const p = { ...P, individualCashLimitCents: 100_000 };
    expect(checkIndividualPurchase({ amountCents: 100_000, method: 'cash' }, p)).toEqual([]);
    const w = checkIndividualPurchase({ amountCents: 150_050, method: 'cash' }, p);
    expect(w[0]).toMatchObject({ code: 'cash_over_limit', blocking: true });
    expect(w[0]!.message).toContain('1500,50 €');
    expect(w[0]!.message).toContain('1000,00 €');
  });
});

describe('purgeable', () => {
  it('écritures plus vieilles que la durée de conservation, préfixe continu par série', () => {
    const a = chain('A', [
      draft({ at: '2019-05-01T10:00:00Z' }),
      draft({ at: '2020-12-08T10:00:00Z' }),
      draft({ at: '2020-12-09T10:00:00Z' }), // pile 6 ans : conservée
      draft({ at: '2019-01-01T10:00:00Z' }), // échue mais après une récente : conservée
    ]);
    const b = chain('B', [draft({ at: '2025-01-01T00:00:00Z' })]);
    const p = purgeable([...a, ...b], '2026-12-09', P);
    expect(p.map((e) => e.id)).toEqual(['A1', 'A2']);
    const kept = [...a, ...b].filter((e) => !p.includes(e));
    expect(verifyChain(kept, { allowTruncatedStart: true })).toEqual({ ok: true });
  });
  it('rien à purger dans un registre récent', () => {
    expect(purgeable(chain('A', [draft()]), '2026-12-09T08:00:00Z', P)).toEqual([]);
  });
});
