import 'server-only';
import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { schema, type createDb } from '@orfesync/db-server';
import { accountEmail } from '@orfesync/auth/email';
import { pendingNotice, upgradePayload, type CatalogPayload, type PortalPayloadV1 } from '@orfesync/consignment';
import { sendEmail } from '@/server/email';

type Db = ReturnType<typeof createDb>;
const KIND = 'sale_notice';
const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.orfesync.fr').replace(/\/$/, '');
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });

/**
 * E-mail à l'atelier quand une boutique déclare (ou annule) une vente sur la page de gestion du dépôt
 * (docs/15_CATALOGUE_DEPOT.md §5.1). Au plus un e-mail par heure : les déclarations suivantes partent avec le cron horaire.
 * Désactivé par l'atelier : la publication porte `notify: false`.
 */
export async function notifySales(db: Db, userId: string, now = new Date()): Promise<'sent' | 'waiting' | 'none' | 'failed'> {
  const [last] = await db
    .select({ at: schema.emailLog.at })
    .from(schema.emailLog)
    .where(and(eq(schema.emailLog.userId, userId), eq(schema.emailLog.kind, KIND), eq(schema.emailLog.status, 'sent')))
    .orderBy(desc(schema.emailLog.at))
    .limit(1);
  // Jamais d'historique : on ne remonte pas au-delà de 24 h.
  const since = last?.at ?? new Date(now.getTime() - 864e5);
  const rows = await db
    .select({ kind: schema.portalEvent.kind, ref: schema.portalEvent.pieceRef, at: schema.portalEvent.at, data: schema.portalEvent.data, pubId: schema.portalEvent.publicationId })
    .from(schema.portalEvent)
    .where(and(eq(schema.portalEvent.userId, userId), inArray(schema.portalEvent.kind, ['sale_declared', 'sale_cancelled']), gt(schema.portalEvent.at, since)));
  if (!rows.length) return 'none';
  const pubIds = [...new Set(rows.map((r) => r.pubId))];
  const pubs = await db
    .select({ id: schema.publication.id, kind: schema.publication.kind, refId: schema.publication.refId, payload: schema.publication.payload })
    .from(schema.publication)
    .where(inArray(schema.publication.id, pubIds));
  const byId = new Map(pubs.filter((p) => p.kind === 'consignment_portal' && (p.payload as { notify?: boolean }).notify !== false).map((p) => [p.id, p]));
  const events = rows.filter((r) => r.ref && byId.has(r.pubId));
  const { send, items } = pendingNotice(
    events.map((e) => ({ at: e.at.toISOString(), ref: `${e.pubId}|${e.ref}`, kind: e.kind as 'sale_declared' | 'sale_cancelled' })),
    last?.at.toISOString() ?? since.toISOString(),
    now,
  );
  if (!items.length) return 'none';
  if (!send) return 'waiting';

  const [u] = await db.select({ email: schema.user.email }).from(schema.user).where(eq(schema.user.id, userId));
  if (!u?.email) return 'none';

  const lines = items.map((it) => {
    const [pubId, ref] = it.ref.split('|') as [string, string];
    const pub = byId.get(pubId)!;
    const p = upgradePayload(pub.payload as CatalogPayload | PortalPayloadV1);
    const piece = p.pieces.find((x) => x.ref.toUpperCase() === ref.toUpperCase());
    const ev = events.find((e) => e.pubId === pubId && e.ref === ref && e.at.toISOString() === it.at);
    const date = (ev?.data as { date?: string } | null)?.date ?? it.at;
    return { shop: p.shop, number: p.number, refId: pub.refId, ref, label: piece?.label ?? ref, cancelled: it.kind === 'sale_cancelled', date };
  });
  const sales = lines.filter((l) => !l.cancelled);
  const shops = [...new Set(lines.map((l) => l.shop))];
  const one = lines.length === 1 ? lines[0]! : null;
  const subject = one
    ? one.cancelled ? `${one.shop} a annulé la vente de ${one.label}` : `${one.shop} a vendu ${one.label}`
    : `${sales.length} vente${sales.length > 1 ? 's' : ''} déclarée${sales.length > 1 ? 's' : ''} par ${shops.length > 1 ? 'vos boutiques' : shops[0]}`;
  const link = `${appUrl()}/confies/depot?id=${encodeURIComponent(lines[0]!.refId)}`;
  const mail = accountEmail({
    subject,
    eyebrow: 'Dépôt en boutique',
    title: subject,
    preheader: 'Vente déclarée sur la page de gestion du dépôt : elle sera enregistrée à la prochaine ouverture de l’app.',
    paragraphs: [
      one
        ? one.cancelled
          ? `La boutique a annulé sa déclaration sur la page de gestion du dépôt n° ${one.number}. L’app remettra la pièce en dépôt à sa prochaine ouverture.`
          : `La boutique l’a déclarée vendue le ${day(one.date)} sur la page de gestion du dépôt n° ${one.number}. La vente s’inscrit dans votre stock et votre livre de police à la prochaine ouverture de l’app.`
        : 'Déclarations faites sur les pages de gestion de vos dépôts. Les ventes s’inscrivent dans votre stock et votre livre de police à la prochaine ouverture de l’app.',
    ],
    rows: lines.slice(0, 12).map((l) => ({ k: l.cancelled ? `Annulée · ${l.ref}` : l.ref, v: `${l.label} — ${l.shop}, ${day(l.date)}` })),
    cta: { label: 'Voir le dépôt', url: link },
    after: ['Pour ne plus recevoir ces e-mails : dans l’app, fiche d’un dépôt → carte « Catalogue boutique ».'],
  });
  let status: 'sent' | 'failed' = 'sent';
  try {
    await sendEmail({ to: u.email, subject: mail.subject, text: mail.text, html: mail.html });
  } catch (e) {
    status = 'failed';
    console.error('[sale-notice]', (e as Error).message);
  }
  await db.insert(schema.emailLog).values({ id: crypto.randomUUID(), userId, kind: KIND, toHash: '-', status }).catch(() => {});
  return status;
}

/** Cron horaire : les ateliers qui ont des déclarations récentes. */
export async function flushSaleNotices(db: Db, now = new Date()): Promise<number> {
  const rows = await db
    .selectDistinct({ userId: schema.portalEvent.userId })
    .from(schema.portalEvent)
    .where(and(inArray(schema.portalEvent.kind, ['sale_declared', 'sale_cancelled']), gt(schema.portalEvent.at, new Date(now.getTime() - 3 * 3_600_000))));
  let sent = 0;
  for (const r of rows) if ((await notifySales(db, r.userId, now).catch(() => 'failed')) === 'sent') sent++;
  return sent;
}
