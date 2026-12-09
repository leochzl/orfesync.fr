import type { Metal, Mg } from '@orfesync/metals';
import type { Movement, MovementNature, PaymentMethod } from '@orfesync/stock';
import { canonicalJson } from './canonical';
import { sha256Hex } from './sha256';
import type {
  ChainCheck,
  CounterpartySnapshot,
  DirectionTotals,
  DraftContext,
  MetalTotals,
  RegistryDirection,
  RegistryDraft,
  RegistryEntry,
  RegistryParams,
  RegistryWarning,
  TransferContext,
} from './types';

/**
 * Empreinte « précédente » de la première écriture d'une série : 64 zéros.
 * Choisi plutôt que '' pour que `prevHash` ait toujours le même format (64 hex) et qu'un champ vide
 * soit toujours une anomalie.
 */
export const GENESIS_HASH = '0'.repeat(64);

const IN_NATURES: ReadonlySet<MovementNature> = new Set<MovementNature>([
  'purchase',
  'purchase_individual',
  'client_material_in',
  'assay_in',
  'return',
]);
const OUT_NATURES: ReadonlySet<MovementNature> = new Set<MovementNature>(['client_material_out', 'assay_out', 'sale']);

const opposite = (d: RegistryDirection): RegistryDirection => (d === 'in' ? 'out' : 'in');

/** Retire récursivement les clés `undefined` (objets simples uniquement). */
function compact<T extends object>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    out[k] = v !== null && typeof v === 'object' && !Array.isArray(v) ? compact(v as object) : v;
  }
  return out as T;
}

/**
 * Sens d'un mouvement au livre de police, ou `null` s'il n'y entre pas.
 * - achats, réceptions, retours de la garantie, retours clients → 'in' ;
 * - restitutions, envois à la garantie, ventes → 'out' ;
 * - fonte, consommation, fabrication, ajustement → null (internes ; l'ajustement est « à valider ») ;
 * - transfert → null, SAUF si `params.consignmentInRegistry` et que `transfer` indique une remise à une
 *   boutique (`toShop` → 'out') ou un retour de boutique (`fromShop` → 'in'). Les deux à la fois → null.
 */
export function registryDirection(
  nature: MovementNature,
  params: RegistryParams,
  transfer?: TransferContext,
): RegistryDirection | null {
  if (IN_NATURES.has(nature)) return 'in';
  if (OUT_NATURES.has(nature)) return 'out';
  if (nature === 'transfer' && params.consignmentInRegistry && transfer) {
    if (transfer.toShop && !transfer.fromShop) return 'out';
    if (transfer.fromShop && !transfer.toShop) return 'in';
  }
  return null;
}

function hasIdDocument(cp: CounterpartySnapshot): boolean {
  return !!cp.idDocument && cp.idDocument.type.trim() !== '' && cp.idDocument.number.trim() !== '';
}

/**
 * Brouillon d'écriture pour un mouvement, ou `null` si le mouvement n'entre pas au livre :
 * métal ou titre absent, métal hors périmètre, poids absent ou < `minWeightMg`, nature non concernée.
 * Erreur explicite pour un achat à un particulier sans pièce d'identité (type + numéro).
 * Contre-mouvement (`movement.reverses`) : sens inversé, `reverses` = `ctx.reversesEntryId`.
 * La contrepartie est copiée (instantané), jamais référencée.
 */
export function draftFromMovement(movement: Movement, ctx: DraftContext, params: RegistryParams): RegistryDraft | null {
  const { metal, fineness, weightMg } = movement;
  if (metal === undefined || fineness === undefined || weightMg === undefined) return null;
  if (!params.metalsInScope.includes(metal)) return null;
  if (weightMg < params.minWeightMg) return null;
  let direction = registryDirection(movement.nature, params, ctx.transfer);
  if (direction === null) return null;
  if (movement.nature === 'purchase_individual' && !hasIdDocument(ctx.counterparty)) {
    throw new Error(
      "Achat à un particulier : la pièce d'identité du vendeur (type et numéro) est obligatoire pour le livre de police.",
    );
  }
  if (movement.reverses) direction = opposite(direction);
  return compact<RegistryDraft>({
    at: movement.at,
    direction,
    nature: movement.nature,
    movementId: movement.id,
    designation: ctx.designation,
    metal,
    fineness,
    weightMg,
    hallmarks: ctx.hallmarks,
    counterparty: compact({ ...ctx.counterparty, idDocument: ctx.counterparty.idDocument && { ...ctx.counterparty.idDocument } }),
    priceCents: movement.totalPriceCents,
    payment: movement.payment?.method,
    docRef: ctx.docRef,
    reverses: movement.reverses ? ctx.reversesEntryId : undefined,
  });
}

function assertDraft(d: RegistryDraft): void {
  const ints: [string, number | undefined][] = [
    ['weightMg', d.weightMg],
    ['fineness', d.fineness],
    ['priceCents', d.priceCents],
  ];
  for (const [name, v] of ints) {
    if (v !== undefined && (!Number.isInteger(v) || v < 0)) {
      throw new Error(`Écriture invalide : ${name} doit être un entier positif ou nul (reçu ${v}).`);
    }
  }
  if (d.fineness > 1000) throw new Error(`Écriture invalide : titre ${d.fineness} ‰ > 1000.`);
  if (!d.designation.trim()) throw new Error('Écriture invalide : désignation vide.');
}

/** Calcule l'empreinte d'une écriture : SHA-256(canonicalJson(écriture sans `hash`) ‖ prevHash). */
export function computeEntryHash(entry: Omit<RegistryEntry, 'hash'> | RegistryEntry): string {
  const { hash: _ignored, ...rest } = entry as RegistryEntry;
  return sha256Hex(canonicalJson(rest) + rest.prevHash);
}

/**
 * Ajoute une écriture chaînée à une série. `entries` peut contenir d'autres séries : seules celles de
 * `opts.series` sont prises en compte. `seq` = dernier + 1 (1 au départ), `prevHash` = empreinte de la
 * dernière (GENESIS_HASH au départ). Ne modifie rien : renvoie la nouvelle écriture.
 */
export function appendEntry(entries: RegistryEntry[], draft: RegistryDraft, opts: { id: string; series: string }): RegistryEntry {
  assertDraft(draft);
  if (entries.some((e) => e.id === opts.id)) throw new Error(`Écriture ${opts.id} déjà présente.`);
  let last: RegistryEntry | undefined;
  for (const e of entries) if (e.series === opts.series && (!last || e.seq > last.seq)) last = e;
  const body = compact({
    ...draft,
    id: opts.id,
    series: opts.series,
    seq: last ? last.seq + 1 : 1,
    prevHash: last ? last.hash : GENESIS_HASH,
  }) as Omit<RegistryEntry, 'hash'>;
  return { ...body, hash: computeEntryHash(body) };
}

/** Libellé lisible d'une écriture : « A-12 ». */
export const entryNumber = (e: Pick<RegistryEntry, 'series' | 'seq'>): string => `${e.series}-${e.seq}`;

/**
 * Brouillon de contre-écriture : mêmes métal, poids, contrepartie, sens inversé, `reverses = entry.id`.
 * Une contre-écriture ne s'annule pas elle-même (refusé) : on réécrit l'écriture juste à la place.
 */
export function reversalDraft(entry: RegistryEntry, at: string, reason?: string): RegistryDraft {
  if (entry.reverses) throw new Error(`L'écriture ${entryNumber(entry)} est déjà une contre-écriture : elle ne s'annule pas.`);
  const { id: _i, series: _s, seq: _q, prevHash: _p, hash: _h, ...draft } = entry;
  const why = reason?.trim() ? ` : ${reason.trim()}` : '';
  return {
    ...draft,
    at,
    direction: opposite(entry.direction),
    designation: `${entry.designation} — annulation de l'écriture ${entryNumber(entry)}${why}`,
    reverses: entry.id,
  };
}

/** Ids des écritures annulées par une contre-écriture. */
export function reversedIds(entries: RegistryEntry[]): Set<string> {
  return new Set(entries.flatMap((e) => (e.reverses ? [e.reverses] : [])));
}

/**
 * Vérifie l'intégrité de toutes les séries (chacune séparément, séries dans l'ordre alphabétique,
 * écritures dans l'ordre de `seq`). Première anomalie renvoyée :
 * - 'sequence' : numérotation non continue (trou, doublon, ne commence pas à 1) ;
 * - 'hash' : l'écriture a été modifiée (empreinte recalculée ≠ empreinte stockée) ;
 * - 'link' : `prevHash` ≠ empreinte de l'écriture précédente (écriture supprimée, insérée ou réécrite avant).
 * `allowTruncatedStart` : après une purge légale, la série peut commencer à un `seq` > 1 ; la première écriture
 * restante sert alors d'ancre (son `prevHash` n'est pas vérifié).
 */
export function verifyChain(entries: RegistryEntry[], opts: { allowTruncatedStart?: boolean } = {}): ChainCheck {
  const bySeries = new Map<string, RegistryEntry[]>();
  for (const e of entries) {
    const list = bySeries.get(e.series) ?? [];
    list.push(e);
    bySeries.set(e.series, list);
  }
  for (const series of [...bySeries.keys()].sort()) {
    const list = [...bySeries.get(series)!].sort((a, b) => a.seq - b.seq);
    let prev: RegistryEntry | undefined;
    for (const e of list) {
      const expectedSeq = prev ? prev.seq + 1 : opts.allowTruncatedStart ? Math.max(1, e.seq) : 1;
      if (!Number.isInteger(e.seq) || e.seq !== expectedSeq) return { ok: false, series, seq: e.seq, reason: 'sequence' };
      if (computeEntryHash(e) !== e.hash) return { ok: false, series, seq: e.seq, reason: 'hash' };
      const anchor = !prev && opts.allowTruncatedStart && e.seq > 1;
      if (!anchor && e.prevHash !== (prev ? prev.hash : GENESIS_HASH)) return { ok: false, series, seq: e.seq, reason: 'link' };
      prev = e;
    }
  }
  return { ok: true };
}

function timeOf(at: string): number {
  const t = Date.parse(at);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

/**
 * Toutes séries confondues, triées par instant (`at`, fuseaux pris en compte), puis série, puis `seq`
 * (affichage, export). Une date illisible est placée à la fin.
 */
export function mergeSeries(entries: RegistryEntry[]): RegistryEntry[] {
  return [...entries].sort((a, b) => {
    const ta = timeOf(a.at);
    const tb = timeOf(b.at);
    if (ta !== tb) return ta < tb ? -1 : 1;
    if (a.series !== b.series) return a.series < b.series ? -1 : 1;
    return a.seq - b.seq;
  });
}

/** Poids fin (mg, arrondi au mg) : poids × titre / 1000. */
export const fineWeightMg = (weightMg: Mg, fineness: number): Mg => Math.round((weightMg * fineness) / 1000);

const zeroTotals = (): DirectionTotals => ({ count: 0, weightMg: 0, fineWeightMg: 0 });

/**
 * Totaux par métal et par sens (poids et poids fin).
 * Règle : le registre MONTRE tout (écritures annulées et contre-écritures restent visibles), mais les TOTAUX
 * sont nets : une contre-écriture est retranchée du sens de l'écriture qu'elle annule (et non ajoutée au sens
 * inverse). Une entrée de 10 g annulée laisse donc 0 g en entrée et 0 g en sortie.
 */
export function totalsByMetal(entries: RegistryEntry[]): Partial<Record<Metal, MetalTotals>> {
  const out: Partial<Record<Metal, MetalTotals>> = {};
  for (const e of entries) {
    const t = (out[e.metal] ??= { in: zeroTotals(), out: zeroTotals(), net: { weightMg: 0, fineWeightMg: 0 } });
    const sign = e.reverses ? -1 : 1;
    const bucket = t[e.reverses ? opposite(e.direction) : e.direction];
    const fine = fineWeightMg(e.weightMg, e.fineness);
    bucket.count += sign;
    bucket.weightMg += sign * e.weightMg;
    bucket.fineWeightMg += sign * fine;
  }
  for (const t of Object.values(out)) {
    t.net = { weightMg: t.in.weightMg - t.out.weightMg, fineWeightMg: t.in.fineWeightMg - t.out.fineWeightMg };
  }
  return out;
}

const euros = (cents: number): string => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

/**
 * Contrôles d'un achat à un particulier (paiement). Avertissements, pas un avis juridique :
 * - espèces au-delà de `individualCashLimitCents` → bloquant ;
 * - limite non définie et paiement en espèces → non bloquant, « limite légale à confirmer ».
 */
export function checkIndividualPurchase(
  purchase: { amountCents: number; method: PaymentMethod },
  params: RegistryParams,
): RegistryWarning[] {
  if (purchase.method !== 'cash') return [];
  const limit = params.individualCashLimitCents;
  if (limit === null) {
    return [
      {
        code: 'cash_limit_unknown',
        message:
          "Paiement en espèces d'un particulier : limite légale à confirmer (bureau de garantie / douane). Privilégiez un virement ou un chèque.",
        blocking: false,
      },
    ];
  }
  if (purchase.amountCents > limit) {
    return [
      {
        code: 'cash_over_limit',
        message: `Paiement en espèces refusé : ${euros(purchase.amountCents)} dépasse la limite paramétrée de ${euros(limit)} pour un achat à un particulier.`,
        blocking: true,
      },
    ];
  }
  return [];
}

/**
 * Écritures purgeables (données personnelles) : plus vieilles que `retentionYears` à la date `today`
 * (date de l'écriture strictement antérieure à today − N ans). Pour garder chaque chaîne vérifiable
 * (`verifyChain(…, { allowTruncatedStart: true })`), on ne renvoie, par série, que le PRÉFIXE continu
 * (par `seq`) d'écritures échues : une écriture échue placée après une écriture récente est conservée.
 */
export function purgeable(entries: RegistryEntry[], today: string, params: RegistryParams): RegistryEntry[] {
  const y = Number(today.slice(0, 4));
  const cutoff = `${String(y - params.retentionYears).padStart(4, '0')}${today.slice(4, 10)}`;
  const bySeries = new Map<string, RegistryEntry[]>();
  for (const e of entries) bySeries.set(e.series, [...(bySeries.get(e.series) ?? []), e]);
  const out: RegistryEntry[] = [];
  for (const series of [...bySeries.keys()].sort()) {
    for (const e of bySeries.get(series)!.sort((a, b) => a.seq - b.seq)) {
      if (e.at.slice(0, 10) >= cutoff) break;
      out.push(e);
    }
  }
  return out;
}
