import Link from 'next/link';
import { and, count, desc, eq, gte, gt, isNull, sql } from 'drizzle-orm';
import { CheckCircle2, CircleAlert, Clock3, Database, HardDrive, Mail, Server, TriangleAlert } from 'lucide-react';
import { schema } from '@orfesync/db-server';
import { db } from '@/server/auth';
import { BAD_BACKUP_STATES, cronRuns } from '@/server/data';
import { Badge, Card, CardBody, CardHeader, KeyValue, PageHeader } from '@/components/ui/card';
import { fmtDate, fmtRelative, num } from '@/lib/utils';
import { APP_URL, WEB_URL } from '@/lib/urls';
import { accountEmailLabel, SYNC_STATE } from '@/lib/labels';

export const metadata = { title: 'État du système' };


async function probe(url: string) {
  const t = Date.now();
  try {
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return { ok: r.ok, ms: Date.now() - t, status: r.status };
  } catch {
    return { ok: false, ms: Date.now() - t, status: 0 };
  }
}

const Ok = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5">{ok ? <CheckCircle2 className="size-4 text-success" /> : <TriangleAlert className="size-4 text-[oklch(0.6_0.14_65)]" />}{children}</span>
);

export default async function SystemStatus() {
  const d = db();
  const since7 = new Date(Date.now() - 7 * 864e5);
  const since30 = new Date(Date.now() - 30 * 864e5);
  const t0 = Date.now();
  await d.execute(sql`select 1`);
  const dbMs = Date.now() - t0;
  const [crons, byStatus, failed, beats, appProbe, webProbe, [users], [sessions], bizMails, [lastPrice], pubs] = await Promise.all([
    cronRuns(d),
    d.select({ channel: schema.notificationLog.channel, status: schema.notificationLog.status, n: count() }).from(schema.notificationLog).where(gte(schema.notificationLog.createdAt, since7)).groupBy(schema.notificationLog.channel, schema.notificationLog.status),
    d.select({ kind: schema.notificationLog.kind, createdAt: schema.notificationLog.createdAt, userId: schema.notificationLog.userId, email: schema.user.email }).from(schema.notificationLog).leftJoin(schema.user, eq(schema.user.id, schema.notificationLog.userId)).where(and(eq(schema.notificationLog.status, 'failed'), gte(schema.notificationLog.createdAt, since7))).orderBy(desc(schema.notificationLog.createdAt)).limit(15),
    d.select({ userId: schema.deviceHeartbeat.userId, label: schema.deviceHeartbeat.label, state: schema.deviceHeartbeat.state, mode: schema.deviceHeartbeat.mode, lastSyncAt: schema.deviceHeartbeat.lastSyncAt, lastExportAt: schema.deviceHeartbeat.lastExportAt, lastSeenAt: schema.deviceHeartbeat.lastSeenAt, name: schema.user.name })
      .from(schema.deviceHeartbeat).innerJoin(schema.user, eq(schema.user.id, schema.deviceHeartbeat.userId)).where(gte(schema.deviceHeartbeat.lastSeenAt, since30)),
    probe(`${APP_URL}/api/health`),
    probe(WEB_URL),
    d.select({ n: count() }).from(schema.user),
    d.select({ n: count() }).from(schema.session).where(gt(schema.session.expiresAt, new Date())),
    d.select({ status: schema.emailLog.status, n: count() }).from(schema.emailLog).where(gte(schema.emailLog.at, since7)).groupBy(schema.emailLog.status),
    d.select({ date: schema.metalPrice.date, source: schema.metalPrice.source, fetchedAt: schema.metalPrice.fetchedAt }).from(schema.metalPrice).orderBy(desc(schema.metalPrice.fetchedAt)).limit(1),
    d.select({ kind: schema.publication.kind, n: count() }).from(schema.publication).where(isNull(schema.publication.revokedAt)).groupBy(schema.publication.kind),
  ]);
  const biz = (status: string) => Number(bizMails.find((r) => r.status === status)?.n ?? 0);
  const pubCount = (kind: string) => Number(pubs.find((r) => r.kind === kind)?.n ?? 0);
  const priceAgeDays = lastPrice ? Math.floor((Date.now() - lastPrice.fetchedAt.getTime()) / 864e5) : null;
  const stat = (channel: string, status: string) => Number(byStatus.find((r) => r.channel === channel && r.status === status)?.n ?? 0);
  const errors = beats.filter((b) => b.state && BAD_BACKUP_STATES.includes(b.state) && b.lastSeenAt >= since7);
  const stale = beats.filter((b) => {
    const last = Math.max(b.lastSyncAt?.getTime() ?? 0, b.lastExportAt?.getTime() ?? 0);
    return last > 0 && Date.now() - last > 7 * 864e5;
  });
  const never = beats.filter((b) => !b.lastSyncAt && !b.lastExportAt);
  const BackupList = ({ rows, empty }: { rows: typeof beats; empty: string }) => rows.length === 0 ? <p className="px-5 pb-4 text-[13px] text-muted-foreground">{empty}</p> : (
    <ul className="divide-y border-t">
      {rows.slice(0, 10).map((b) => (
        <li key={`${b.userId}${b.label}`} className="flex items-center justify-between gap-3 px-5 py-2 text-[13px]">
          <Link href={`/ateliers/${b.userId}`} className="truncate font-medium hover:underline">{b.name}</Link>
          <span className="shrink-0 text-[12px] text-muted-foreground">{b.label ?? 'appareil'} · {SYNC_STATE[b.state ?? ''] ?? b.state ?? '—'} · vu {fmtRelative(b.lastSeenAt)}</span>
        </li>
      ))}
    </ul>
  );
  const CronRow = ({ name, run, late, every }: { name: string; run: Awaited<ReturnType<typeof cronRuns>>['daily']; late: boolean; every: string }) => (
    <div className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13.5px]">
      <Clock3 className="size-4 text-muted-foreground" />
      <span className="min-w-40 flex-1"><span className="block font-medium">{name}</span><span className="block text-[12px] text-muted-foreground">{every}</span></span>
      <span className="text-[12.5px] text-muted-foreground">{run ? `dernière exécution ${fmtRelative(run.at)} (${fmtDate(run.at, 'dd/MM HH:mm')})` : 'aucune exécution enregistrée'}</span>
      <Badge tone={late ? 'warning' : 'success'} dot>{late ? 'En retard' : 'OK'}</Badge>
    </div>
  );
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="État du système" description="Tâches planifiées, e-mails, sauvegardes, cours des métaux et services. Indicateurs techniques uniquement." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader icon={<Clock3 />} title="Tâches planifiées" description="Cron Triggers du Worker app (apps/app/custom-worker.mjs)." />
          <div className="divide-y border-t">
            <CronRow name="Tâche quotidienne" every="rappels de fin d’essai, purges, alertes sauvegarde, réconciliation Stripe, cours des métaux, expiration des publications" run={crons.daily} late={crons.dailyLate} />
            <CronRow name="Tâche horaire" every="relances, expiration des publications" run={crons.hourly} late={crons.hourlyLate} />
          </div>
          {(!crons.daily || !crons.hourly) && <p className="border-t px-5 py-2.5 text-[12px] text-muted-foreground">Le suivi des exécutions commence avec cette version de l’app : « aucune exécution » est normal jusqu’au premier passage après déploiement.</p>}
        </Card>

        <Card>
          <CardHeader icon={<Server />} title="Services" />
          <CardBody>
            <KeyValue items={[
              ['App', <Ok key="a" ok={appProbe.ok}>{appProbe.ok ? `en ligne · ${appProbe.ms} ms` : `injoignable (${appProbe.status || 'délai'})`}</Ok>],
              ['Site', <Ok key="w" ok={webProbe.ok}>{webProbe.ok ? `en ligne · ${webProbe.ms} ms` : `injoignable (${webProbe.status || 'délai'})`}</Ok>],
              ['Base de données', <Ok key="d" ok={dbMs < 1500}>{dbMs} ms</Ok>],
              ['E-mails (admin)', <Ok key="e" ok={!!process.env.RESEND_API_KEY}>{process.env.RESEND_API_KEY ? 'Resend configuré' : 'non configuré (console)'}</Ok>],
              ['Cours des métaux', <Ok key="m" ok={priceAgeDays !== null && priceAgeDays <= 3}>{lastPrice ? `cours du ${lastPrice.date} (${lastPrice.source}) · relevé ${fmtRelative(lastPrice.fetchedAt)}` : 'aucun cours enregistré (saisie manuelle)'}</Ok>],
              ['2FA admin', <Ok key="f" ok={process.env.ADMIN_2FA_OPTIONAL !== '1'}>{process.env.ADMIN_2FA_OPTIONAL === '1' ? 'facultative (urgence)' : 'obligatoire'}</Ok>],
            ]} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<Database />} title="Volumétrie" />
          <CardBody>
            <KeyValue items={[
              ['Comptes', num(Number(users?.n ?? 0))],
              ['Sessions ouvertes', num(Number(sessions?.n ?? 0))],
              ['Appareils actifs (30 j)', num(beats.length)],
              ['Publications actives', `${num(pubCount('showcase'))} vitrine(s) · ${num(pubCount('consignment_portal'))} portail(s) · ${num(pubCount('sent_invoice'))} facture(s)`],
            ]} />
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader icon={<Mail />} title="E-mails — 7 derniers jours" description="E-mails de compte (sécurité, abonnement) et e-mails envoyés par les ateliers (factures, tickets, relances) : type et statut seulement." />
          <CardBody>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[['E-mails de compte envoyés', stat('email', 'sent') + stat('email', 'delivered')], ['… en échec', stat('email', 'failed')], ['E-mails des ateliers', biz('sent')], ['… en échec', biz('failed')]].map(([l, v], i) => (
                <div key={i} className="border bg-brand-50/30 px-3 py-2.5"><p className="text-[12px] text-muted-foreground">{l}</p><p className="display mt-1 text-[24px]">{num(v as number)}</p></div>
              ))}
            </div>
          </CardBody>
          {failed.length > 0 && (
            <ul className="divide-y border-t">
              {failed.map((f, i) => (
                <li key={i} className="flex items-center gap-3 px-5 py-2 text-[13px]">
                  <CircleAlert className="size-3.5 text-danger" />
                  <span className="flex-1">{accountEmailLabel(f.kind)}</span>
                  {f.email && <Link href={`/ateliers/${f.userId}`} className="truncate text-muted-foreground hover:underline">{f.email}</Link>}
                  <span className="w-28 text-right text-[12px] text-muted-foreground">{fmtRelative(f.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon={<HardDrive />} title="Sauvegardes en erreur" description={`${errors.length} appareil${errors.length > 1 ? 's' : ''} (7 j)`} />
          <BackupList rows={errors} empty="Aucune sauvegarde en erreur." />
        </Card>
        <Card>
          <CardHeader icon={<HardDrive />} title="Sauvegardes anciennes" description={`Plus de 7 jours · ${never.length} appareil${never.length > 1 ? 's' : ''} jamais sauvegardé${never.length > 1 ? 's' : ''}`} />
          <BackupList rows={[...stale, ...never]} empty="Toutes les sauvegardes sont récentes." />
        </Card>
      </div>
    </div>
  );
}
