import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { desc, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { upgradePayload, type CatalogPayload, type PortalPayloadV1 } from '@orfesync/consignment';
import { addPortalEvent, findLive, getDb } from '@/server/publications';
import { canCancelOnPortal, portalState } from '@/features/consignment/portal-state';
import { CatalogView, type PieceState } from '@/features/consignment/catalog/catalog-view';
import { appOrigins } from '@/server/public-origin';
import { codeFor, refLink } from '@/server/referral';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { absolute: 'Gestion du dépôt' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

function Gone() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center p-6 text-center">
      <div>
        <h1 className="display text-2xl">Lien inactif</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ce lien de dépôt a été retiré ou a expiré. Contactez l’atelier pour en recevoir un nouveau.</p>
      </div>
    </main>
  );
}

/**
 * Page de gestion du dépôt pour la boutique (docs/15_CATALOGUE_DEPOT.md §5) : lien privé, sans compte.
 * La boutique y déclare ses ventes (annulables 24 h), imprime sa fiche d'accès, télécharge la liste.
 */
export default async function DepotManage({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  if (!process.env.DATABASE_URL || !/^[\w-]{20,100}$/.test(jeton)) return <Gone />;
  const db = getDb();
  const pub = await findLive(db, { token: jeton }).catch(() => null);
  if (!pub || pub.kind !== 'consignment_portal') return <Gone />;
  const payload = upgradePayload(pub.payload as CatalogPayload | PortalPayloadV1);
  const events = await db
    .select({ kind: schema.portalEvent.kind, pieceRef: schema.portalEvent.pieceRef, at: schema.portalEvent.at })
    .from(schema.portalEvent)
    .where(eq(schema.portalEvent.publicationId, pub.id))
    .orderBy(desc(schema.portalEvent.at));

  // Journal des consultations : au plus une par heure.
  const lastView = events.find((e) => e.kind === 'viewed');
  const h = await headers();
  if (!lastView || Date.now() - lastView.at.getTime() > 3_600_000) {
    const ip = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    await addPortalEvent(db, pub, { kind: 'viewed', ip }).catch(() => {});
  }

  const state = portalState(payload, events.map((e) => ({ kind: e.kind, pieceRef: e.pieceRef, at: e.at.toISOString() })));
  const now = Date.now();
  const pieceStates: Record<string, PieceState> = {};
  for (const [k, s] of state) pieceStates[k] = { sold: s.sold, ...(s.sold ? { at: s.at, canCancel: canCancelOnPortal(s, now, payload.cancelHours ?? 24) } : {}) };
  const soldRefs = [...state.values()].filter((s) => s.sold).map((s) => s.ref);

  // Adresse de cette page (fiche d'accès) : origine connue de l'app, jamais tirée des en-têtes sans contrôle.
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').toLowerCase();
  const origin = appOrigins().find((o) => new URL(o).host.toLowerCase() === host) ?? appOrigins()[0] ?? '';
  const code = await codeFor(db, pub.userId, payload.workshop.name).catch(() => null);
  const links = { home: refLink(code, 'gestion'), shops: refLink(code, 'gestion', '/boutiques'), signup: refLink(code, 'gestion') };

  return <CatalogView payload={payload} soldRefs={soldRefs} mode="manage" token={jeton} pieceStates={pieceStates} links={links} manageUrl={`${origin}/depot/${jeton}`} />;
}
