'use client';
import { activeDeclarations } from '@orfesync/consignment';
import type { ConsignmentRecord, LocalStore } from '@orfesync/db-local';
import type { PortalPayload } from '@/features/consignment/portal-state';
import { addDays, reverseConsignmentSale, writeConsignmentSale } from './consignments';
import { workshopName } from './workshop';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';

/**
 * Portail boutique, côté app : publication du dépôt (contenu minimal) et application des événements
 * venus du portail (ventes déclarées, annulations, consultations). L'app reste la source de vérité :
 * le portail ne touche jamais au stock, il dépose des événements que l'app transforme en mouvements.
 */

export const CANCEL_HOURS = 24;
/** Le lien expire à l'échéance + 60 jours (docs/7_CONFIES.md §5). */
export const PORTAL_GRACE_DAYS = 60;

export class PortalError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  if (isDemo()) throw new PortalError(0, DEMO_BLOCKED);
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw new PortalError(0, 'Hors ligne : réessayez une fois connecté(e).');
  const r = await fetch(url, { ...init, cache: 'no-store', headers: { 'content-type': 'application/json', ...(init.headers ?? {}) } });
  if (r.status === 401) throw new PortalError(401, 'Reconnectez-vous pour publier.');
  if (r.status === 503) throw new PortalError(503, 'La publication n’est pas disponible sur ce serveur.');
  if (!r.ok) throw new PortalError(r.status, ((await r.json().catch(() => ({}))) as { error?: string }).error ?? `Erreur ${r.status}`);
  return (await r.json()) as T;
}

/** Vignette d'une photo (data URL JPEG), seulement si elle reste légère. */
function thumbOf(store: LocalStore, blobId: string | undefined): string | undefined {
  const b = blobId ? store.get('blobs', blobId) : undefined;
  const t = b?.thumb || undefined;
  return t && t.length < 60_000 ? t : undefined;
}

export function portalPayload(store: LocalStore, c: ConsignmentRecord): PortalPayload {
  const shop = store.get('clients', c.shopId);
  const refOf = new Map(c.pieces.map((p) => [p.pieceId, p.ref]));
  const returned = new Set(c.returnedIds);
  return {
    v: 1,
    workshop: workshopName(store.get('workshop', 'workshop')),
    shop: shop?.name ?? '',
    number: c.number,
    startDate: c.startDate,
    dueDate: c.dueDate,
    publishedAt: new Date().toISOString(),
    status: c.status === 'returning' ? 'returning' : 'active',
    pieces: c.pieces
      .filter((p) => !returned.has(p.pieceId))
      .map((p) => {
        const piece = store.get('pieces', p.pieceId);
        const photo = thumbOf(store, piece?.photoBlobIds[0]);
        return { ref: p.ref, label: piece?.label ?? p.ref, pricePublicCents: p.pricePublicCents, ...(photo ? { photo } : {}) };
      }),
    sold: activeDeclarations(c.declarations).map((d) => ({ ref: refOf.get(d.pieceId) ?? '', at: d.at, source: d.source })).filter((s) => s.ref),
    cancelHours: CANCEL_HOURS,
  };
}

/** Publie (ou met à jour) le portail d'un dépôt. Le lien reste le même d'une mise à jour à l'autre. */
export async function publishPortal(store: LocalStore, id: string): Promise<string> {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  if (c.status !== 'active' && c.status !== 'returning') throw new Error('Seul un dépôt en cours se publie.');
  const expiresAt = `${addDays(c.dueDate, PORTAL_GRACE_DAYS)}T23:59:59.000Z`;
  const r = await call<{ token: string; url: string | null }>('/api/publications', {
    method: 'POST',
    body: JSON.stringify({ kind: 'consignment_portal', refId: c.id, payload: portalPayload(store, c), expiresAt }),
  });
  const url = r.url ?? `${location.origin}/depot/${r.token}`;
  await store.update('consignments', id, { portalPublished: true, portalUrl: url });
  return url;
}

/** Retire le portail (le lien ne marche plus). */
export async function unpublishPortal(store: LocalStore, id: string) {
  await call('/api/publications?' + new URLSearchParams({ kind: 'consignment_portal', refId: id }), { method: 'DELETE' });
  await store.update('consignments', id, { portalPublished: false, portalUrl: undefined });
}

/** Met à jour le portail s'il est publié (après un relevé, un réassort…) ; silencieux hors ligne. */
export async function refreshPortal(store: LocalStore, id: string) {
  const c = store.get('consignments', id);
  if (!c?.portalPublished) return;
  try {
    if (c.status === 'closed' || c.status === 'cancelled') await unpublishPortal(store, id);
    else await publishPortal(store, id);
  } catch {
    /* hors ligne : la prochaine ouverture de Confiés republiera */
  }
}

interface ServerEvent {
  id: string;
  kind: string;
  pieceRef: string | null;
  data: { date?: string } | null;
  at: string;
  publication: { kind: string; refId: string } | null;
}

let pulling: Promise<{ applied: number }> | null = null;

/**
 * Récupère les événements du portail et les applique (idempotent : chaque événement appliqué est noté dans
 * `portalEventIds` du dépôt, puis marqué consommé côté serveur).
 * - sale_declared → déclaration (source portail) + mouvement `sale` + livre de police ;
 * - sale_cancelled → déclaration annulée + contre-mouvement ;
 * - viewed → date de dernière consultation.
 */
export function syncPortalEvents(store: LocalStore): Promise<{ applied: number }> {
  if (pulling) return pulling;
  pulling = (async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return { applied: 0 };
    let events: ServerEvent[];
    try {
      events = (await call<{ events: ServerEvent[] }>('/api/portal/events', { method: 'GET' })).events;
    } catch {
      return { applied: 0 };
    }
    const consumed: string[] = [];
    const touched = new Set<string>();
    let applied = 0;
    for (const e of events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
      const cid = e.publication?.kind === 'consignment_portal' ? e.publication.refId : null;
      const c = cid ? store.get('consignments', cid) : undefined;
      if (!c) {
        if (e.publication?.kind === 'consignment_portal') consumed.push(e.id); // dépôt supprimé : rien à appliquer
        continue;
      }
      if (c.portalEventIds?.includes(e.id)) {
        consumed.push(e.id);
        continue;
      }
      try {
        const ok = await applyEvent(store, c, e);
        if (ok) {
          applied++;
          touched.add(c.id);
        }
        consumed.push(e.id);
      } catch (err) {
        // Événement inapplicable (pièce déjà revenue, dépôt clos…) : on le garde noté pour ne pas boucler.
        console.warn('Portail : événement ignoré', e.id, err);
        await store.update('consignments', c.id, { portalEventIds: [...(store.get('consignments', c.id)?.portalEventIds ?? []), e.id] });
        consumed.push(e.id);
      }
    }
    if (consumed.length) await call('/api/portal/events', { method: 'POST', body: JSON.stringify({ ids: consumed }) }).catch(() => {});
    for (const id of touched) await refreshPortal(store, id);
    return { applied };
  })().finally(() => (pulling = null));
  return pulling;
}

async function applyEvent(store: LocalStore, c: ConsignmentRecord, e: ServerEvent): Promise<boolean> {
  const ids = [...(c.portalEventIds ?? []), e.id];
  if (e.kind === 'viewed') {
    await store.update('consignments', c.id, { portalViewedAt: e.at, portalEventIds: ids });
    return false;
  }
  const dep = c.pieces.find((p) => p.ref.trim().toUpperCase() === (e.pieceRef ?? '').trim().toUpperCase());
  if (!dep) {
    await store.update('consignments', c.id, { portalEventIds: ids });
    return false;
  }
  const declared = activeDeclarations(c.declarations).find((d) => d.pieceId === dep.pieceId);
  if (e.kind === 'sale_declared') {
    if (declared || (c.status !== 'active' && c.status !== 'returning')) {
      await store.update('consignments', c.id, { portalEventIds: ids });
      return false;
    }
    const saleAt = e.data?.date && /^\d{4}-\d{2}-\d{2}$/.test(e.data.date) ? `${e.data.date}T12:00:00.000Z` : e.at;
    await store.batch((b) => {
      writeConsignmentSale(b, store, c, dep.pieceId, saleAt);
      b.update('consignments', c.id, { declarations: [...c.declarations, { pieceId: dep.pieceId, at: e.at, source: 'portal' }], portalEventIds: ids });
    });
    return true;
  }
  if (e.kind === 'sale_cancelled') {
    if (!declared || declared.source !== 'portal') {
      await store.update('consignments', c.id, { portalEventIds: ids });
      return false;
    }
    const now = new Date().toISOString();
    await store.batch((b) => {
      reverseConsignmentSale(b, store, c, dep.pieceId, `Vente annulée par la boutique — dépôt ${c.number}`);
      b.update('consignments', c.id, { declarations: c.declarations.map((d) => (d === declared ? { ...d, cancelledAt: now } : d)), portalEventIds: ids });
    });
    return true;
  }
  await store.update('consignments', c.id, { portalEventIds: ids });
  return false;
}
