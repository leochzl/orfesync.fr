'use client';
import { activeDeclarations, buildCatalogPayload, type CatalogPayload } from '@orfesync/consignment';
import { WORKSHOP_ID, type ConsignmentRecord, type LocalStore } from '@orfesync/db-local';
import { eshopPhotoIds, publicPhotoUrl } from '@/lib/eshop-photos';
import { addDays, reverseConsignmentSale, writeConsignmentSale } from './consignments';
import { workshopName } from './workshop';
import { publicCategory } from './catalog-groups';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';

/**
 * Catalogue de dépôt et page de gestion boutique (docs/15_CATALOGUE_DEPOT.md), côté app : publication du dépôt
 * (contenu minimal) et application des événements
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

type PhotoUrl = (blobId: string) => Promise<string | null | undefined>;

/**
 * Contenu publié du dépôt (catalogue public et page de gestion, docs/15_CATALOGUE_DEPOT.md §3), construit depuis
 * les données locales. `photoUrl` donne l'adresse de chaque photo : copie publique pour la publication, photo locale
 * pour l'aperçu dans l'app. Liste blanche : `buildCatalogPayload` ne recopie aucun coût ni prix pro.
 */
export async function catalogPayload(store: LocalStore, c: ConsignmentRecord, photoUrl: PhotoUrl, extra?: { catalogUrl?: string }): Promise<CatalogPayload> {
  const shop = store.get('clients', c.shopId);
  const w = store.get('workshop', WORKSHOP_ID);
  const refOf = new Map(c.pieces.map((p) => [p.pieceId, p.ref]));
  const returned = new Set(c.returnedIds);
  const deposited = c.pieces.filter((p) => !returned.has(p.pieceId));
  const pieces = deposited.map((p) => ({ dep: p, piece: store.get('pieces', p.pieceId) }));
  const modelIds = [...new Set(pieces.map((x) => x.piece?.modelId).filter((x): x is string => !!x))];
  const url = async (id: string | undefined) => (id ? ((await photoUrl(id)) ?? undefined) : undefined);
  const models = await Promise.all(
    modelIds.map(async (id) => {
      const m = store.get('models', id)!;
      const photos = (await Promise.all(eshopPhotoIds(store, id).map((b) => url(b)))).filter((u): u is string => !!u);
      return { id, name: m.name, collection: m.collection, category: publicCategory(store.all('catalogGroups'), m.category), description: m.description, photos, own: new Set(m.photoBlobIds) };
    }),
  );
  const ownPhotos = new Map(models.map((m) => [m.id, m.own]));
  const variantIds = new Set(pieces.map((x) => x.piece?.variantId).filter(Boolean));
  const variants = store.all('variants').filter((v) => variantIds.has(v.id));
  return buildCatalogPayload({
    workshop: {
      name: workshopName(w),
      logo: await url(w?.branding?.logoBlobId),
      accent: w?.branding?.accent,
      city: w?.address?.city,
      instagram: w?.showcase?.instagram,
      website: w?.showcase?.website,
    },
    shop: shop?.name ?? '',
    number: c.number,
    startDate: c.startDate,
    dueDate: c.dueDate,
    status: c.status === 'returning' ? 'returning' : 'active',
    cancelHours: CANCEL_HOURS,
    pieces: await Promise.all(
      pieces.map(async ({ dep, piece }) => {
        // Photo propre à la pièce, si elle n'est pas déjà une photo du modèle.
        const own = piece?.photoBlobIds[0];
        const photo = own && !(piece?.modelId && ownPhotos.get(piece.modelId)?.has(own)) ? await url(own) : undefined;
        return { ref: dep.ref, label: piece?.label ?? dep.ref, pricePublicCents: dep.pricePublicCents, modelId: piece?.modelId, variantId: piece?.variantId, photo };
      }),
    ),
    models: models.map(({ own: _own, ...m }) => m),
    variants: variants.map((v) => ({ id: v.id, modelId: v.modelId, label: v.label, size: v.size, metal: v.metal, fineness: v.fineness, finish: v.finish, refWeightMg: v.refWeightMg, pricePublicCents: v.pricePublicCents })),
    sold: activeDeclarations(c.declarations).map((d) => ({ ref: refOf.get(d.pieceId) ?? '', at: d.at, source: d.source })).filter((s) => s.ref),
    showWeight: c.catalogShowWeight === true,
    ...(extra?.catalogUrl ? { catalogUrl: extra.catalogUrl } : {}),
  });
}

/** Aperçu dans l'app (aussi en mode démonstration) : photos locales, rien n'est publié. */
export function catalogPreview(store: LocalStore, c: ConsignmentRecord): Promise<CatalogPayload> {
  return catalogPayload(store, c, async (id) => store.get('blobs', id)?.data);
}

const expiryOf = (c: ConsignmentRecord) => `${addDays(c.dueDate, PORTAL_GRACE_DAYS)}T23:59:59.000Z`;

/**
 * Publie (ou met à jour) le catalogue public du dépôt et, si demandé ou déjà publiée, sa page de gestion.
 * Les liens restent les mêmes d'une mise à jour à l'autre. Photos et logo copiés sur le stockage public.
 */
export async function publishCatalog(store: LocalStore, id: string, opts: { management?: boolean } = {}): Promise<{ catalogUrl: string; manageUrl?: string; payload: CatalogPayload }> {
  const c = store.get('consignments', id);
  if (!c) throw new Error('Dépôt introuvable.');
  if (c.status !== 'active' && c.status !== 'returning') throw new Error('Seul un dépôt en cours se publie.');
  if (isDemo()) throw new PortalError(0, DEMO_BLOCKED);
  const payload = await catalogPayload(store, c, (b) => publicPhotoUrl(store, b));
  const expiresAt = expiryOf(c);
  const cat = await call<{ token: string; url: string | null }>('/api/publications', {
    method: 'POST',
    body: JSON.stringify({ kind: 'consignment_catalog', refId: c.id, payload, expiresAt }),
  });
  const catalogUrl = cat.url ?? `${location.origin}/c/${cat.token}`;
  let manageUrl: string | undefined;
  if (opts.management || c.portalPublished) {
    const r = await call<{ token: string; url: string | null }>('/api/publications', {
      method: 'POST',
      body: JSON.stringify({ kind: 'consignment_portal', refId: c.id, payload: { ...payload, catalogUrl, ...(store.get('workshop', WORKSHOP_ID)?.notifyPortalSales === false ? { notify: false } : {}) }, expiresAt }),
    });
    manageUrl = r.url ?? `${location.origin}/depot/${r.token}`;
  }
  await store.update('consignments', id, { catalogUrl, ...(manageUrl ? { portalPublished: true, portalUrl: manageUrl } : {}) });
  return { catalogUrl, ...(manageUrl ? { manageUrl } : {}), payload };
}

/** Publie (ou met à jour) le catalogue ET la page de gestion. Renvoie le lien de gestion. */
export async function publishPortal(store: LocalStore, id: string): Promise<string> {
  return (await publishCatalog(store, id, { management: true })).manageUrl!;
}

/** Retire la page de gestion seule (la boutique ne peut plus déclarer ses ventes). */
export async function unpublishPortal(store: LocalStore, id: string) {
  await call('/api/publications?' + new URLSearchParams({ kind: 'consignment_portal', refId: id }), { method: 'DELETE' });
  await store.update('consignments', id, { portalPublished: false, portalUrl: undefined });
}

/** Retire le catalogue public et la page de gestion (les deux liens ne marchent plus). */
export async function unpublishCatalog(store: LocalStore, id: string) {
  await call('/api/publications?' + new URLSearchParams({ kind: 'consignment_catalog', refId: id }), { method: 'DELETE' });
  await call('/api/publications?' + new URLSearchParams({ kind: 'consignment_portal', refId: id }), { method: 'DELETE' });
  await store.update('consignments', id, { catalogUrl: undefined, portalPublished: false, portalUrl: undefined });
}

/** Met à jour les pages publiées (après un relevé, un réassort…) ; silencieux hors ligne. */
export async function refreshPortal(store: LocalStore, id: string) {
  const c = store.get('consignments', id);
  if (!c?.portalPublished && !c?.catalogUrl) return;
  try {
    if (c.status === 'closed' || c.status === 'cancelled') await unpublishCatalog(store, id);
    else await publishCatalog(store, id);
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
      const pubKind = e.publication?.kind;
      const cid = pubKind === 'consignment_portal' || pubKind === 'consignment_catalog' ? e.publication!.refId : null;
      const c = cid ? store.get('consignments', cid) : undefined;
      if (!c) {
        if (cid) consumed.push(e.id); // dépôt supprimé : rien à appliquer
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
    const field = e.publication?.kind === 'consignment_catalog' ? 'catalogViewedAt' : 'portalViewedAt';
    await store.update('consignments', c.id, { [field]: e.at, portalEventIds: ids });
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
