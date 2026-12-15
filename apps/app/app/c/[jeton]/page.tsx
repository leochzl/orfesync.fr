import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { upgradePayload, type CatalogPayload, type PortalPayloadV1 } from '@orfesync/consignment';
import { addPortalEvent, findLive, getDb } from '@/server/publications';
import { portalState } from '@/features/consignment/portal-state';
import { CatalogView } from '@/features/consignment/catalog/catalog-view';
import { codeFor, refLink } from '@/server/referral';

export const dynamic = 'force-dynamic';

const ROBOTS = { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } } as const;

type Params = { params: Promise<{ jeton: string }> };

async function load(jeton: string) {
  if (!process.env.DATABASE_URL || !/^[\w-]{20,100}$/.test(jeton)) return null;
  const db = getDb();
  const pub = await findLive(db, { token: jeton }).catch(() => null);
  if (!pub || pub.kind !== 'consignment_catalog') return null;
  return { db, pub, payload: upgradePayload(pub.payload as CatalogPayload | PortalPayloadV1) };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { jeton } = await params;
  const got = await load(jeton);
  if (!got) return { title: { absolute: 'Catalogue' }, robots: ROBOTS };
  const { payload: p } = got;
  const title = `${p.workshop.name} — pièces disponibles chez ${p.shop}`;
  const image = p.models.find((m) => m.photos[0])?.photos[0];
  return {
    title: { absolute: title },
    description: `${p.pieces.length} pièces faites main par ${p.workshop.name}, en dépôt chez ${p.shop}.`,
    robots: ROBOTS,
    referrer: 'no-referrer',
    openGraph: { title, ...(image ? { images: [image] } : {}) },
  };
}

function Gone() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center p-6 text-center">
      <div>
        <h1 className="display text-2xl">Catalogue indisponible</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ce catalogue a été retiré ou le dépôt est terminé. Contactez l’atelier pour en recevoir un nouveau.</p>
      </div>
    </main>
  );
}

/** Catalogue public d'un dépôt (docs/15_CATALOGUE_DEPOT.md §4) : lecture seule, sans compte, non indexé. */
export default async function DepotCatalog({ params }: Params) {
  const { jeton } = await params;
  const got = await load(jeton);
  if (!got) return <Gone />;
  const { db, pub, payload } = got;

  // Ventes déclarées sur la page de gestion depuis la dernière publication : elles sortent aussi du catalogue.
  const [manage] = await db
    .select({ id: schema.publication.id })
    .from(schema.publication)
    .where(and(eq(schema.publication.userId, pub.userId), eq(schema.publication.kind, 'consignment_portal'), eq(schema.publication.refId, pub.refId), isNull(schema.publication.revokedAt)));
  const events = manage
    ? await db
        .select({ kind: schema.portalEvent.kind, pieceRef: schema.portalEvent.pieceRef, at: schema.portalEvent.at })
        .from(schema.portalEvent)
        .where(eq(schema.portalEvent.publicationId, manage.id))
        .orderBy(desc(schema.portalEvent.at))
    : [];
  const state = portalState(payload, events.map((e) => ({ kind: e.kind, pieceRef: e.pieceRef, at: e.at.toISOString() })));
  const soldRefs = [...state.values()].filter((s) => s.sold).map((s) => s.ref);

  // Journal des consultations : au plus une par heure.
  const [lastView] = await db
    .select({ at: schema.portalEvent.at })
    .from(schema.portalEvent)
    .where(and(eq(schema.portalEvent.publicationId, pub.id), eq(schema.portalEvent.kind, 'viewed')))
    .orderBy(desc(schema.portalEvent.at))
    .limit(1);
  if (!lastView || Date.now() - lastView.at.getTime() > 3_600_000) {
    const h = await headers();
    const ip = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    await addPortalEvent(db, pub, { kind: 'viewed', ip }).catch(() => {});
  }

  // Liens parrainés du PROPRIÉTAIRE de la publication (docs/9_PROPAGATION.md §6).
  const code = await codeFor(db, pub.userId, payload.workshop.name).catch(() => null);
  const links = { home: refLink(code, 'catalogue'), shops: refLink(code, 'catalogue', '/boutiques'), signup: refLink(code, 'catalogue') };

  return <CatalogView payload={payload} soldRefs={soldRefs} mode="public" links={links} />;
}
