import { type NextRequest } from 'next/server';
import { eq, or } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { db, requireAdmin } from '@/server/auth';

export const dynamic = 'force-dynamic';

/**
 * Export RGPD (art. 15 accès / art. 20 portabilité) des données SERVEUR d'un compte, en JSON.
 * Exclus volontairement : mot de passe (haché), jetons (sessions, Drive/OneDrive, liens secrets des publications),
 * empreintes (IP, destinataires d'e-mails). Les données de l'atelier (stock, pièces, registres,
 * compta) sont sur ses appareils : export depuis l'app.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const d = db();
  const [user] = await d.select({ id: schema.user.id, name: schema.user.name, email: schema.user.email, emailVerified: schema.user.emailVerified, createdAt: schema.user.createdAt, updatedAt: schema.user.updatedAt, role: schema.user.role, twoFactorEnabled: schema.user.twoFactorEnabled, stripeCustomerId: schema.user.stripeCustomerId }).from(schema.user).where(eq(schema.user.id, id));
  if (!user) return new Response('Compte introuvable', { status: 404 });
  const [entitlement, trialRequests, sessions, devices, publications, portalEvents, emails, notifications, drive, onedrive, nextcloud, tickets, ticketMessages] = await Promise.all([
    d.select().from(schema.entitlement).where(eq(schema.entitlement.userId, id)),
    d.select({ createdAt: schema.trialRequest.createdAt, email: schema.trialRequest.email, firstName: schema.trialRequest.firstName, lastName: schema.trialRequest.lastName, city: schema.trialRequest.city, workshopType: schema.trialRequest.workshopType, workshopName: schema.trialRequest.workshopName, source: schema.trialRequest.source, message: schema.trialRequest.message, status: schema.trialRequest.status, trialDays: schema.trialRequest.trialDays }).from(schema.trialRequest).where(or(eq(schema.trialRequest.userId, id), eq(schema.trialRequest.email, user.email))),
    d.select({ createdAt: schema.session.createdAt, updatedAt: schema.session.updatedAt, expiresAt: schema.session.expiresAt, ipAddress: schema.session.ipAddress, userAgent: schema.session.userAgent }).from(schema.session).where(eq(schema.session.userId, id)),
    d.select().from(schema.deviceHeartbeat).where(eq(schema.deviceHeartbeat.userId, id)),
    d.select({ id: schema.publication.id, kind: schema.publication.kind, refId: schema.publication.refId, slug: schema.publication.slug, payload: schema.publication.payload, expiresAt: schema.publication.expiresAt, revokedAt: schema.publication.revokedAt, createdAt: schema.publication.createdAt, updatedAt: schema.publication.updatedAt }).from(schema.publication).where(eq(schema.publication.userId, id)),
    d.select({ publicationId: schema.portalEvent.publicationId, kind: schema.portalEvent.kind, pieceRef: schema.portalEvent.pieceRef, data: schema.portalEvent.data, at: schema.portalEvent.at, consumedAt: schema.portalEvent.consumedAt }).from(schema.portalEvent).where(eq(schema.portalEvent.userId, id)),
    d.select({ kind: schema.emailLog.kind, status: schema.emailLog.status, at: schema.emailLog.at }).from(schema.emailLog).where(eq(schema.emailLog.userId, id)),
    d.select({ kind: schema.notificationLog.kind, channel: schema.notificationLog.channel, status: schema.notificationLog.status, createdAt: schema.notificationLog.createdAt }).from(schema.notificationLog).where(eq(schema.notificationLog.userId, id)),
    d.select({ googleEmail: schema.driveLink.googleEmail, createdAt: schema.driveLink.createdAt }).from(schema.driveLink).where(eq(schema.driveLink.userId, id)),
    d.select({ accountEmail: schema.onedriveLink.accountEmail, createdAt: schema.onedriveLink.createdAt }).from(schema.onedriveLink).where(eq(schema.onedriveLink.userId, id)),
    d.select({ server: schema.nextcloudLink.server, loginName: schema.nextcloudLink.loginName, updatedAt: schema.nextcloudLink.updatedAt }).from(schema.nextcloudLink).where(eq(schema.nextcloudLink.userId, id)),
    d.select({ id: schema.supportTicket.id, number: schema.supportTicket.number, kind: schema.supportTicket.kind, subject: schema.supportTicket.subject, status: schema.supportTicket.status, context: schema.supportTicket.context, createdAt: schema.supportTicket.createdAt }).from(schema.supportTicket).where(eq(schema.supportTicket.userId, id)),
    d.select({ ticketId: schema.supportMessage.ticketId, author: schema.supportMessage.author, body: schema.supportMessage.body, createdAt: schema.supportMessage.createdAt }).from(schema.supportMessage).innerJoin(schema.supportTicket, eq(schema.supportTicket.id, schema.supportMessage.ticketId)).where(eq(schema.supportTicket.userId, id)),
  ]);
  const body = {
    export: { generatedAt: new Date().toISOString(), by: 'OrfèSync (SOBO UNIPESSOAL)', scope: 'Données serveur du compte. Les données de l’atelier (stock, pièces, ventes, registres, compta) sont sur ses appareils et s’exportent depuis l’app (Réglages › Données).' },
    account: user,
    subscription: entitlement[0] ?? null,
    trialRequests,
    sessions,
    devices,
    publications: publications.map((p) => ({ ...p, events: portalEvents.filter((e) => e.publicationId === p.id).map(({ publicationId: _, ...e }) => e) })),
    sentEmails: emails,
    accountEmails: notifications,
    storageLinks: { googleDrive: drive[0] ?? null, oneDrive: onedrive[0] ?? null, nextcloud: nextcloud[0] ?? null },
    support: tickets.map((t) => ({ ...t, messages: ticketMessages.filter((m) => m.ticketId === t.id).map(({ ticketId: _, ...m }) => m) })),
  };
  await d.insert(schema.adminAudit).values({ id: crypto.randomUUID(), adminId: admin.id, action: 'account.export', targetUserId: id, payload: null });
  const slug = user.email.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  return new Response(JSON.stringify(body, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="orfesync-export-${slug}-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
}
