/**
 * Portail boutique (docs/7_CONFIES.md §5) : contenu publié et état affiché.
 * Module pur (ni React ni DOM, ni serveur) : utilisé par l'app (publication), la page publique et l'API.
 */

/** Contenu minimal publié : jamais de coût de revient, de prix pro, d'adresse de l'atelier ni d'autres boutiques. */
export interface PortalPayload {
  v: 1;
  /** Nom commercial de l'atelier. */
  workshop: string;
  shop: string;
  number: string;
  startDate: string;
  dueDate: string;
  /** Horodatage de la publication : les événements du portail plus récents priment sur `sold`. */
  publishedAt: string;
  status: 'active' | 'returning';
  pieces: { ref: string; label: string; pricePublicCents: number; photo?: string }[];
  /** Ventes connues de l'app au moment de la publication. */
  sold: { ref: string; at: string; source: 'portal' | 'statement' | 'return' }[];
  /** Délai d'annulation d'une déclaration faite sur le portail (heures). */
  cancelHours: number;
}

export interface PortalEventLite {
  kind: string;
  pieceRef: string | null;
  at: string;
}

export type PortalPieceState = { ref: string; sold: false } | { ref: string; sold: true; at: string; viaPortal: boolean };

const norm = (s: string) => s.trim().toUpperCase();

/**
 * État de chaque pièce : ventes publiées par l'app, puis événements du portail POSTÉRIEURS à la publication
 * (pas encore appliqués par l'app) — le dernier événement par pièce l'emporte.
 */
export function portalState(payload: Pick<PortalPayload, 'pieces' | 'sold' | 'publishedAt'>, events: PortalEventLite[]): Map<string, PortalPieceState> {
  const out = new Map<string, PortalPieceState>();
  for (const p of payload.pieces) out.set(norm(p.ref), { ref: p.ref, sold: false });
  for (const s of payload.sold) {
    const k = norm(s.ref);
    if (out.has(k)) out.set(k, { ref: out.get(k)!.ref, sold: true, at: s.at, viaPortal: s.source === 'portal' });
  }
  const after = events
    .filter((e) => e.pieceRef && (e.kind === 'sale_declared' || e.kind === 'sale_cancelled') && Date.parse(e.at) > Date.parse(payload.publishedAt))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const e of after) {
    const k = norm(e.pieceRef!);
    const cur = out.get(k);
    if (!cur) continue;
    out.set(k, e.kind === 'sale_declared' ? { ref: cur.ref, sold: true, at: e.at, viaPortal: true } : { ref: cur.ref, sold: false });
  }
  return out;
}

/** Une déclaration faite sur le portail s'annule pendant `hours` heures. */
export const canCancelOnPortal = (s: PortalPieceState, now: number, hours: number) =>
  s.sold && s.viaPortal && now - Date.parse(s.at) <= hours * 3_600_000;
