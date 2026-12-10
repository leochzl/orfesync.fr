import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { desc, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { addPortalEvent, findLive, getDb } from '@/server/publications';
import { canCancelOnPortal, portalState, type PortalPayload } from '@/features/consignment/portal-state';
import { PortalPieceActions, PrintButton } from '@/features/consignment/portal-actions';
import { codeFor, refLink } from '@/server/referral';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: { absolute: 'Pièces en dépôt' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

const eur = (c: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(c / 100);
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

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

/** Portail boutique public (docs/7_CONFIES.md §5) : lecture de la publication, sans compte. */
export default async function DepotPortal({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  if (!process.env.DATABASE_URL || !/^[\w-]{20,100}$/.test(jeton)) return <Gone />;
  const db = getDb();
  const pub = await findLive(db, { token: jeton }).catch(() => null);
  if (!pub || pub.kind !== 'consignment_portal') return <Gone />;
  const payload = pub.payload as PortalPayload;
  const events = await db
    .select({ kind: schema.portalEvent.kind, pieceRef: schema.portalEvent.pieceRef, at: schema.portalEvent.at })
    .from(schema.portalEvent)
    .where(eq(schema.portalEvent.publicationId, pub.id))
    .orderBy(desc(schema.portalEvent.at));

  // Journal des consultations : au plus une par heure.
  const lastView = events.find((e) => e.kind === 'viewed');
  if (!lastView || Date.now() - lastView.at.getTime() > 3_600_000) {
    const h = await headers();
    const ip = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    await addPortalEvent(db, pub, { kind: 'viewed', ip }).catch(() => {});
  }

  const state = portalState(payload, events.map((e) => ({ kind: e.kind, pieceRef: e.pieceRef, at: e.at.toISOString() })));
  const now = Date.now();
  const rows = payload.pieces.map((p) => ({ p, s: state.get(p.ref.trim().toUpperCase())! }));
  const onDeposit = rows.filter((r) => !r.s.sold);
  const sold = rows.filter((r) => r.s.sold);
  const open = payload.status === 'active';
  // Lien parrainé avec le code du PROPRIÉTAIRE de la publication (docs/9_PROPAGATION.md §6), calculé au rendu.
  const code = await codeFor(db, pub.userId, payload.workshop).catch(() => null);
  const shopsUrl = refLink(code, 'portail', '/boutiques');
  const homeUrl = refLink(code, 'portail');

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10 print:max-w-none print:p-0">
      <header className="mb-6 border-b pb-4">
        <p className="text-[13px] text-muted-foreground">{payload.workshop}</p>
        <h1 className="display text-[26px] sm:text-[32px]">Dépôt n° {payload.number}</h1>
        <p className="mt-1 text-[14px]">
          {payload.shop} · du {day(payload.startDate)} au {day(payload.dueDate)}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[13px]">
          <span><strong className="font-mono">{onDeposit.length}</strong> en boutique</span>
          <span><strong className="font-mono">{sold.length}</strong> vendue{sold.length > 1 ? 's' : ''}</span>
          <span>Valeur en boutique : <strong className="font-mono">{eur(onDeposit.reduce((s, r) => s + r.p.pricePublicCents, 0))}</strong></span>
          <PrintButton />
        </div>
        {open ? (
          <p className="mt-3 text-[13px] text-muted-foreground print:hidden">Une pièce vendue ? Touchez « Vendue ». Vous pouvez annuler pendant {payload.cancelHours ?? 24} h ; au-delà, contactez l’atelier.</p>
        ) : (
          <p className="mt-3 text-[13px] font-medium text-warning print:hidden">Retour du dépôt en cours : les déclarations sont fermées.</p>
        )}
      </header>

      <ul className="divide-y border bg-surface">
        {rows.map(({ p, s }) => (
          <li key={p.ref} className="flex items-center gap-3 p-3 break-inside-avoid">
            {p.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photo} alt="" className="size-16 shrink-0 border object-cover" />
            ) : (
              <div className="size-16 shrink-0 border bg-muted" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{p.label}</p>
              <p className="font-mono text-[12.5px] text-muted-foreground">{p.ref}</p>
              <p className="font-mono text-[14px]">{eur(p.pricePublicCents)}</p>
            </div>
            <div className="shrink-0 text-right">
              {s.sold ? (
                <p className="text-[13px] font-medium text-success">Vendue{s.at ? ` le ${new Date(s.at).toLocaleDateString('fr-FR')}` : ''}</p>
              ) : (
                <p className="text-[13px] text-muted-foreground print:block">En boutique</p>
              )}
              {open && <PortalPieceActions token={jeton} pieceRef={p.ref} sold={s.sold} canCancel={canCancelOnPortal(s, now, payload.cancelHours ?? 24)} />}
            </div>
          </li>
        ))}
      </ul>
      <aside className="mt-8 border border-dashed bg-surface p-4 text-[13.5px] print:hidden sm:p-5">
        <p className="font-medium">Vous travaillez avec plusieurs créateurs ?</p>
        <p className="mt-1 text-muted-foreground">Demandez-leur ce portail : chaque vente se déclare d’un geste, sans tableau à remplir, et les relevés arrivent tout prêts.</p>
        <a href={shopsUrl} target="_blank" rel="noopener" className="mt-2 inline-flex min-h-10 items-center font-mono text-[12.5px] text-primary-strong hover:underline">Ce que le portail apporte aux boutiques →</a>
      </aside>
      <p className="mt-6 text-center text-[11.5px] text-muted-foreground print:hidden">
        Lien privé, à ne pas diffuser · Portail fourni par <a href={homeUrl} target="_blank" rel="noopener" className="underline hover:text-foreground">OrfèSync</a>
      </p>
    </main>
  );
}
