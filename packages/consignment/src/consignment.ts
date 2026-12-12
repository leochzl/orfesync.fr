import { daysBetween } from './dates';
import type {
  ConsignedPiece,
  Consignment,
  ConsignmentState,
  ConsignmentStatus,
  ConsignmentTerms,
  DepositedPiece,
  ReturnReconciliation,
  SaleDeclaration,
  SettlementLine,
} from './types';

/**
 * Prix net revenant à la créatrice pour une pièce.
 * - commission : prix public × (1 − taux / 100), arrondi au centime le plus proche (demi-centime vers le haut) ;
 * - wholesale : prix pro de la pièce.
 */
export function netPriceCents(piece: Pick<ConsignedPiece, 'pricePublicCents' | 'priceProCents'>, terms: ConsignmentTerms): number {
  if (terms.mode === 'wholesale') return piece.priceProCents;
  if (!Number.isFinite(terms.ratePct) || terms.ratePct < 0 || terms.ratePct > 100) {
    throw new Error(`Taux de commission invalide : ${terms.ratePct} %`);
  }
  // Calcul en entiers quand c'est possible pour éviter les erreurs de flottants (ex. 37,5 %).
  return Math.round((piece.pricePublicCents * (10_000 - Math.round(terms.ratePct * 100))) / 10_000);
}

/** Déclarations actives (non annulées). */
export const activeDeclarations = (declarations: SaleDeclaration[]): SaleDeclaration[] =>
  declarations.filter((d) => !d.cancelledAt);

const strip = ({ pieceId, ref, pricePublicCents, priceProCents }: ConsignedPiece): ConsignedPiece => ({
  pieceId,
  ref,
  pricePublicCents,
  priceProCents,
});

/**
 * État d'un dépôt. Priorité par pièce : revenue (scannée au retour) > vendue (déclaration active) > manquante > en dépôt.
 * Les déclarations annulées et celles qui concernent des pièces hors dépôt sont ignorées.
 * `valuePublicCents` / `valueNetCents` = valeur des pièces ENCORE en dépôt ; `dueCents` = somme des nets vendus ;
 * `daysToDue` = jours jusqu'à l'échéance (négatif si dépassée).
 */
export function consignmentState(
  c: Consignment,
  declarations: SaleDeclaration[],
  returnedIds: string[],
  missingIds: string[],
  today: string,
): ConsignmentState {
  const sold = new Set(activeDeclarations(declarations).map((d) => d.pieceId));
  const returned = new Set(returnedIds);
  const missing = new Set(missingIds);
  const state: ConsignmentState = {
    onDeposit: [],
    sold: [],
    returned: [],
    missing: [],
    valuePublicCents: 0,
    valueNetCents: 0,
    dueCents: 0,
    daysToDue: daysBetween(today, c.dueDate),
  };
  for (const p of c.pieces) {
    const piece = strip(p);
    if (returned.has(p.pieceId)) state.returned.push(piece);
    else if (sold.has(p.pieceId)) {
      state.sold.push(piece);
      state.dueCents += netPriceCents(p, c.terms);
    } else if (missing.has(p.pieceId)) state.missing.push(piece);
    else {
      state.onDeposit.push(piece);
      state.valuePublicCents += p.pricePublicCents;
      state.valueNetCents += netPriceCents(p, c.terms);
    }
  }
  return state;
}

const normRef = (s: string): string => s.trim().toUpperCase();

/**
 * Rapprochement de l'inventaire de retour. `scanned` contient des ids de pièce ou des références
 * (références comparées sans casse ni espaces autour ; scans en double ignorés).
 * - scannée → revenue (même si déclarée vendue : la déclaration est erronée, signalée dans `conflicts`) ;
 * - non scannée et déclarée vendue → vendue ;
 * - non scannée, non déclarée → manquante ;
 * - scan qui ne correspond à aucune pièce du dépôt → inattendu (valeur scannée telle quelle, une seule fois).
 */
export function reconcileReturn(c: Consignment, scanned: string[], declarations: SaleDeclaration[]): ReturnReconciliation {
  const byId = new Map(c.pieces.map((p) => [p.pieceId, p]));
  const byRef = new Map(c.pieces.map((p) => [normRef(p.ref), p]));
  const declared = new Set(activeDeclarations(declarations).map((d) => d.pieceId));
  const seen = new Set<string>();
  const unexpected: string[] = [];
  const unexpectedSeen = new Set<string>();
  for (const raw of scanned) {
    const s = raw.trim();
    if (!s) continue;
    const piece = byId.get(s) ?? byRef.get(normRef(s));
    if (piece) seen.add(piece.pieceId);
    else if (!unexpectedSeen.has(normRef(s))) {
      unexpectedSeen.add(normRef(s));
      unexpected.push(s);
    }
  }
  const out: ReturnReconciliation = { returned: [], sold: [], missing: [], unexpected, conflicts: [] };
  for (const p of c.pieces) {
    if (seen.has(p.pieceId)) {
      out.returned.push(p.pieceId);
      if (declared.has(p.pieceId)) out.conflicts.push(p.pieceId);
    } else if (declared.has(p.pieceId)) out.sold.push(p.pieceId);
    else out.missing.push(p.pieceId);
  }
  return out;
}

/**
 * Une déclaration de vente peut être annulée par la boutique pendant `hours` heures (24 par défaut),
 * bornes comprises, si elle ne l'est pas déjà. Une date `now` antérieure à la déclaration (horloges décalées) est acceptée.
 */
export function canCancelDeclaration(decl: SaleDeclaration, now: string, hours = 24): boolean {
  if (decl.cancelledAt) return false;
  const at = Date.parse(decl.at);
  const t = Date.parse(now);
  if (Number.isNaN(at) || Number.isNaN(t)) return false;
  return t - at <= hours * 3_600_000;
}

/** Lignes de la facture de règlement : une par pièce vendue, au prix net, « {ref} — dépôt n° {number} ». */
export function settlementLines(
  soldPieces: (ConsignedPiece & { weightMg?: number; fineness?: number })[],
  terms: ConsignmentTerms,
  consignmentNumber: string,
): SettlementLine[] {
  return soldPieces.map((p) => {
    const line: SettlementLine = {
      label: `${p.ref} — dépôt n° ${consignmentNumber}`,
      nature: 'sale',
      qty: 1,
      unitPriceCents: netPriceCents(p, terms),
      pieceId: p.pieceId,
    };
    if (p.weightMg !== undefined) line.weightMg = p.weightMg;
    if (p.fineness !== undefined) line.fineness = p.fineness;
    return line;
  });
}

/** Total d'une liste de lignes de règlement. */
export const settlementTotalCents = (lines: SettlementLine[]): number => lines.reduce((s, l) => s + l.unitPriceCents * l.qty, 0);

/**
 * Ajoute des pièces à un dépôt (nouvel objet, l'original n'est pas modifié).
 * - brouillon : les pièces rejoignent le bon initial (avenant 0) ;
 * - en cours : nouvel avenant = dernier avenant + 1 ;
 * - retour en cours, clos ou annulé : refusé.
 * Refuse une pièce déjà présente dans le dépôt (par id ou référence), un doublon dans l'ajout, une liste vide.
 */
export function addPieces(c: Consignment, pieces: ConsignedPiece[], at: string): Consignment {
  if (c.status !== 'draft' && c.status !== 'active') {
    throw new Error(`Dépôt ${c.number} ${STATUS_LABELS[c.status].toLowerCase()} : ajout de pièces impossible.`);
  }
  if (pieces.length === 0) throw new Error('Aucune pièce à ajouter.');
  const ids = new Set(c.pieces.map((p) => p.pieceId));
  const refs = new Set(c.pieces.map((p) => normRef(p.ref)));
  for (const p of pieces) {
    if (ids.has(p.pieceId) || refs.has(normRef(p.ref))) throw new Error(`La pièce ${p.ref} est déjà dans le dépôt ${c.number}.`);
    ids.add(p.pieceId);
    refs.add(normRef(p.ref));
  }
  const addendum = c.status === 'draft' ? 0 : Math.max(0, ...c.pieces.map((p) => p.addendum)) + 1;
  const added: DepositedPiece[] = pieces.map((p) => ({ ...strip(p), addedAt: at, addendum }));
  return { ...c, pieces: [...c.pieces, ...added] };
}

export const STATUS_LABELS: Record<ConsignmentStatus, string> = {
  draft: 'Brouillon',
  active: 'En cours',
  returning: 'Retour en cours',
  closed: 'Clos',
  cancelled: 'Annulé',
};

/** Transitions permises : brouillon → en cours → retour en cours → clos ; brouillon / en cours → annulé. */
export const TRANSITIONS: Readonly<Record<ConsignmentStatus, readonly ConsignmentStatus[]>> = {
  draft: ['active', 'cancelled'],
  active: ['returning', 'cancelled'],
  returning: ['closed'],
  closed: [],
  cancelled: [],
};

export const canTransition = (from: ConsignmentStatus, to: ConsignmentStatus): boolean => TRANSITIONS[from].includes(to);

/** Étape suivante du cycle normal (hors annulation), ou null en fin de cycle. */
export function nextStatus(from: ConsignmentStatus): ConsignmentStatus | null {
  return TRANSITIONS[from].find((s) => s !== 'cancelled') ?? null;
}

/** Change le statut (nouvel objet) ou lève une erreur si la transition est interdite. */
export function transition(c: Consignment, to: ConsignmentStatus): Consignment {
  if (!canTransition(c.status, to)) {
    throw new Error(`Dépôt ${c.number} : passage « ${STATUS_LABELS[c.status]} » → « ${STATUS_LABELS[to]} » interdit.`);
  }
  return { ...c, status: to };
}

/**
 * Un dépôt annulé peut redevenir brouillon s'il n'a jamais été remis à la boutique : pas de signature et aucun
 * mouvement de stock rattaché (un brouillon n'en crée aucun ; les pièces sont restées à l'atelier).
 * `movementCount` = mouvements du journal dont le document est ce dépôt.
 */
export function canRestoreDraft(c: Pick<Consignment, 'status'> & { signature?: unknown }, movementCount: number): boolean {
  return c.status === 'cancelled' && !c.signature && movementCount === 0;
}

/** Rétablit un brouillon annulé (nouvel objet), tel qu'il était : pièces, dates et conditions inchangées. */
export function restoreDraft<T extends Consignment & { signature?: unknown }>(c: T, movementCount: number): T {
  if (!canRestoreDraft(c, movementCount)) {
    throw new Error(`Dépôt ${c.number} : seul un brouillon annulé, jamais remis à la boutique, peut être rétabli.`);
  }
  return { ...c, status: 'draft' };
}

/**
 * Dépôts en cours arrivant à échéance dans `days` jours ou moins (échéance dépassée comprise),
 * triés par échéance.
 */
export function dueSoon(consignments: Consignment[], today: string, days = 14): Consignment[] {
  return consignments
    .filter((c) => c.status === 'active' && daysBetween(today, c.dueDate) <= days)
    .sort((a, b) => daysBetween(b.dueDate, a.dueDate));
}
