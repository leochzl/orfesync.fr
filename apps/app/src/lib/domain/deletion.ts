/**
 * Supprimer un modèle, une déclinaison, une pièce ou une matière (docs/13_ERGONOMIE.md §1 bis).
 *
 * On ne supprime que ce qui n'a pas d'histoire : le journal des mouvements et le livre de police ne s'effacent jamais.
 * - Pièce supprimable : entrée seulement par un inventaire (stock de départ, import), sans rien d'autre depuis
 *   (vente, dépôt, salon, déplacement, facture, certificat, réservation, envoi au bureau de garantie).
 *   Son entrée reçoit un contre-mouvement (et une contre-écriture au livre si elle y figure), puis la fiche part.
 *   Une pièce issue d'un lot de fabrication part en annulant le lot (la matière consommée revient avec elle).
 * - Déclinaison : supprimable si toutes ses pièces le sont et qu'aucun brouillon de lot ne la fabrique.
 * - Modèle : supprimable si toutes ses déclinaisons et pièces le sont ; part avec elles.
 * - Matière : supprimable si elle n'a jamais bougé (aucun mouvement) et ne figure dans aucune nomenclature.
 * Sinon : archiver (la fiche disparaît des listes, l'historique reste).
 */
import { OUTSIDE } from '@orfesync/stock';
import type { LocalStore, MovementRecord, Piece, TableName } from '@orfesync/db-local';
import { reverseInBatch } from './materials';

export interface Blocked {
  /** Ce qui reste : « TRL-26A-0001 », « Bague Lune · 54 ». */
  label: string;
  reason: string;
}

export interface DeletePlan {
  models: string[];
  variants: string[];
  pieces: string[];
  /** Entrées d'inventaire à annuler par contre-mouvement. */
  reverse: string[];
  /** Modèles gardés (et pourquoi), à archiver plutôt. */
  keptModels: { id: string; name: string; reasons: Blocked[] }[];
  keptVariants: { id: string; label: string; reasons: Blocked[] }[];
  keptPieces: Blocked[];
}

const live = <T extends { deletedAt?: string }>(rows: T[]) => rows.filter((r) => !r.deletedAt);

/** Index des références aux pièces, construit une fois par plan. */
function pieceRefs(store: LocalStore) {
  const movesByPiece = new Map<string, MovementRecord[]>();
  const all = store.all('movements');
  const reversed = new Set(all.filter((m) => m.reverses).map((m) => m.reverses!));
  for (const m of all) if (m.pieceId) (movesByPiece.get(m.pieceId) ?? movesByPiece.set(m.pieceId, []).get(m.pieceId)!).push(m);
  const used = new Map<string, string>();
  const mark = (id: string | undefined, why: string) => { if (id && !used.has(id)) used.set(id, why); };
  for (const i of live(store.all('invoices'))) for (const l of i.lines) mark(l.pieceId, i.status === 'draft' ? 'sur un brouillon de facture ou de devis' : 'facturée');
  for (const c of live(store.all('consignments'))) if (c.status !== 'cancelled') for (const p of c.pieces) mark(p.pieceId, 'dans un dépôt');
  for (const s of live(store.all('posSales'))) for (const l of s.lines) mark(l.pieceId, 'vendue en caisse');
  for (const c of live(store.all('certificates'))) mark(c.pieceId, 'certificat émis');
  for (const a of live(store.all('assayShipments'))) for (const id of a.pieceIds) mark(id, 'envoyée au bureau de garantie');
  return { movesByPiece, reversed, used };
}

type Refs = ReturnType<typeof pieceRefs>;

/** Pourquoi une pièce ne peut pas être supprimée (undefined : elle peut l'être) et ses entrées à annuler. */
function pieceVerdict(store: LocalStore, p: Piece, refs: Refs): { reason?: string; reverse: string[] } {
  const used = refs.used.get(p.id);
  if (used) return { reason: used, reverse: [] };
  if (p.reservedAt) return { reason: 'réservée pour une cliente', reverse: [] };
  const active = (refs.movesByPiece.get(p.id) ?? []).filter((m) => !m.reverses && !refs.reversed.has(m.id));
  if (active.some((m) => m.docType === 'production')) {
    const batch = p.batchId ? store.get('productionBatches', p.batchId) : undefined;
    return { reason: `issue du lot ${batch?.number ?? 'de fabrication'} : annulez le lot`, reverse: [] };
  }
  const entry = (m: MovementRecord) => m.docType === 'inventory' && m.fromLocationId === OUTSIDE;
  if (active.some((m) => !entry(m))) return { reason: 'a un historique (vente, dépôt, salon, déplacement…)', reverse: [] };
  return { reverse: active.map((m) => m.id) };
}

/** Ce que supprimerait la demande, et ce qui resterait (avec la raison). */
export function planDelete(store: LocalStore, target: { modelIds?: string[]; variantIds?: string[]; pieceIds?: string[] }): DeletePlan {
  const refs = pieceRefs(store);
  const plan: DeletePlan = { models: [], variants: [], pieces: [], reverse: [], keptModels: [], keptVariants: [], keptPieces: [] };
  const pieces = live(store.all('pieces'));
  const variants = live(store.all('variants'));
  const drafts = live(store.all('productionBatches')).filter((b) => b.status === 'draft');
  const seenPieces = new Set<string>();

  /** Vérifie un groupe de pièces ; renvoie les blocages, et ne retient les pièces qu'avec `commit`. */
  const checkPieces = (list: Piece[]) => {
    const out: { blocked: Blocked[]; ok: { id: string; reverse: string[] }[] } = { blocked: [], ok: [] };
    for (const p of list) {
      const v = pieceVerdict(store, p, refs);
      if (v.reason) out.blocked.push({ label: p.ref, reason: v.reason });
      else out.ok.push({ id: p.id, reverse: v.reverse });
    }
    return out;
  };
  const take = (ok: { id: string; reverse: string[] }[]) => {
    for (const p of ok) {
      if (seenPieces.has(p.id)) continue;
      seenPieces.add(p.id);
      plan.pieces.push(p.id);
      plan.reverse.push(...p.reverse);
    }
  };
  const variantCheck = (vId: string) => {
    const r = checkPieces(pieces.filter((p) => p.variantId === vId));
    const lot = drafts.find((b) => b.lines.some((l) => l.variantId === vId));
    if (lot) r.blocked.push({ label: `Lot ${lot.number}`, reason: 'brouillon de lot qui la fabrique' });
    return r;
  };

  for (const modelId of target.modelIds ?? []) {
    const m = store.get('models', modelId);
    if (!m || m.deletedAt) continue;
    const vs = variants.filter((v) => v.modelId === modelId);
    const checks = vs.map((v) => variantCheck(v.id));
    const loose = checkPieces(pieces.filter((p) => p.modelId === modelId && !vs.some((v) => v.id === p.variantId)));
    const lot = drafts.find((b) => b.modelId === modelId);
    const blocked = [...checks.flatMap((c) => c.blocked), ...loose.blocked, ...(lot ? [{ label: `Lot ${lot.number}`, reason: 'brouillon de lot qui fabrique ce modèle' }] : [])];
    if (blocked.length) { plan.keptModels.push({ id: modelId, name: m.name, reasons: blocked }); continue; }
    plan.models.push(modelId);
    plan.variants.push(...vs.map((v) => v.id));
    take([...checks.flatMap((c) => c.ok), ...loose.ok]);
  }
  for (const vId of target.variantIds ?? []) {
    const v = store.get('variants', vId);
    if (!v || v.deletedAt || plan.variants.includes(vId)) continue;
    const c = variantCheck(vId);
    const label = [store.get('models', v.modelId)?.name, v.label].filter(Boolean).join(' · ');
    if (c.blocked.length) { plan.keptVariants.push({ id: vId, label, reasons: c.blocked }); continue; }
    plan.variants.push(vId);
    take(c.ok);
  }
  const loose = checkPieces((target.pieceIds ?? []).map((id) => store.get('pieces', id)).filter((p): p is Piece => !!p && !p.deletedAt && !seenPieces.has(p.id)));
  plan.keptPieces.push(...loose.blocked);
  take(loose.ok);
  return plan;
}

/** Résumé lisible d'un blocage : « 3 pièces vendues ou en dépôt (TRL-0001, TRL-0002…) ». */
export function blockedSummary(reasons: Blocked[], max = 3): string {
  const byReason = new Map<string, string[]>();
  for (const r of reasons) (byReason.get(r.reason) ?? byReason.set(r.reason, []).get(r.reason)!).push(r.label);
  return [...byReason].map(([why, labels]) => `${labels.slice(0, max).join(', ')}${labels.length > max ? ` et ${labels.length - max} autre${labels.length - max > 1 ? 's' : ''}` : ''} : ${why}`).join(' ; ');
}

/**
 * Écrit la suppression en un seul lot : contre-mouvements des entrées d'inventaire (et contre-écritures au livre),
 * puis tombstones des pièces, déclinaisons et modèles. Renvoie de quoi annuler quand rien n'a été écrit au journal.
 */
export async function applyDelete(store: LocalStore, plan: DeletePlan, reason = 'Suppression de la fiche'): Promise<{ removed: { table: TableName; id: string }[] }> {
  const removed: { table: TableName; id: string }[] = [
    ...plan.pieces.map((id) => ({ table: 'pieces' as const, id })),
    ...plan.variants.map((id) => ({ table: 'variants' as const, id })),
    ...plan.models.map((id) => ({ table: 'models' as const, id })),
  ];
  if (!removed.length) return { removed };
  const now = new Date().toISOString();
  await store.batch((b) => {
    if (plan.reverse.length) reverseInBatch(b, store, plan.reverse, reason, now);
    for (const r of removed) b.update(r.table, r.id, { deletedAt: now } as never);
  });
  return { removed };
}

/** Annule une suppression qui n'a rien écrit au journal (aucune pièce en stock) : les fiches reviennent telles quelles. */
export async function restoreDeleted(store: LocalStore, removed: { table: TableName; id: string }[]) {
  await store.batch((b) => { for (const r of removed) b.update(r.table, r.id, { deletedAt: undefined } as never); });
}

/** Matière : pourquoi elle ne peut pas être supprimée (undefined : elle peut l'être). */
export function materialDeleteBlock(store: LocalStore, materialId: string): string | undefined {
  if (store.all('movements').some((m) => m.materialId === materialId)) return 'elle a des mouvements (achat, fonte, fabrication, inventaire) : archivez-la';
  const inBom = (bom?: { materialId: string }[]) => !!bom?.some((l) => l.materialId === materialId);
  const m = live(store.all('models')).find((x) => inBom(x.bom));
  if (m) return `elle figure dans la nomenclature de « ${m.name} »`;
  const v = live(store.all('variants')).find((x) => inBom(x.bom));
  if (v) return `elle figure dans la nomenclature d’une déclinaison (« ${store.get('models', v.modelId)?.name ?? v.label} »)`;
  if (live(store.all('productionBatches')).some((b) => b.materialsUsed.some((u) => u.materialId === materialId))) return 'elle figure dans un lot de fabrication';
  return undefined;
}
