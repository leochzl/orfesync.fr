import 'server-only';
import { and, count, desc, eq, gt, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import { schema, type Db } from '@orfesync/db-server';
import { accountState, PRICE, trialEnd, type AccountState } from '@/lib/account';

/** États de synchro en échec remontés par le signal de vie des appareils (`device_heartbeat.state`). */
export const BAD_BACKUP_STATES = ['error', 'needs-remote', 'foreign'];

export interface AccountRow {
  id: string;
  name: string;
  email: string;
  role: string | null;
  createdAt: Date;
  hasPassword: boolean;
  status: string | null;
  plan: string | null;
  /** Offre : app | site (docs/17_SITE_BOUTIQUE.md §2). */
  offer: string | null;
  trialDays: number | null;
  trialStartedAt: Date | null;
  trialEndsAt: Date | null;
  periodEnd: Date | null;
  cancelAtPeriodEnd: boolean | null;
  stripeSubscriptionId: string | null;
  stripeCustomerId: string | null;
  lastSeen: Date | null;
  devices: number;
  workshopName: string | null;
  workshopType: string | null;
  backupMode: string | null;
  twoFactorEnabled: boolean | null;
  state: AccountState;
  trialEnd: Date | null;
}

/** Tous les comptes avec leur abonnement et des signaux d'usage (dates et compteurs seulement, jamais de contenu). */
export async function listAccounts(d: Db, onlyUserId?: string): Promise<AccountRow[]> {
  const q = d
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
      role: schema.user.role,
      createdAt: schema.user.createdAt,
      twoFactorEnabled: schema.user.twoFactorEnabled,
      stripeCustomerId: schema.user.stripeCustomerId,
      status: schema.entitlement.status,
      plan: schema.entitlement.plan,
      offer: schema.entitlement.offer,
      trialDays: schema.entitlement.trialDays,
      trialStartedAt: schema.entitlement.trialStartedAt,
      trialEndsAt: schema.entitlement.trialEndsAt,
      periodEnd: schema.entitlement.currentPeriodEnd,
      cancelAtPeriodEnd: schema.entitlement.cancelAtPeriodEnd,
      stripeSubscriptionId: schema.entitlement.stripeSubscriptionId,
      hasPassword: sql<boolean>`exists (select 1 from account a where a.user_id = "user".id and a.provider_id = 'credential')`,
      lastSeen: sql<Date | null>`greatest((select max(s.updated_at) from session s where s.user_id = "user".id), (select max(h.last_seen_at) from device_heartbeat h where h.user_id = "user".id))`,
      devices: sql<number>`(select count(*)::int from device_heartbeat h where h.user_id = "user".id)`,
      workshopName: sql<string | null>`(select t.workshop_name from trial_request t where t.user_id = "user".id or t.email = "user".email order by (t.user_id = "user".id) desc nulls last, t.created_at desc limit 1)`,
      workshopType: sql<string | null>`(select t.workshop_type from trial_request t where t.user_id = "user".id or t.email = "user".email order by (t.user_id = "user".id) desc nulls last, t.created_at desc limit 1)`,
      backupMode: sql<string | null>`(select h.mode from device_heartbeat h where h.user_id = "user".id order by h.last_seen_at desc limit 1)`,
    })
    .from(schema.user)
    .leftJoin(schema.entitlement, eq(schema.entitlement.userId, schema.user.id))
    .where(onlyUserId ? eq(schema.user.id, onlyUserId) : undefined)
    .orderBy(desc(schema.user.createdAt))
    .limit(2000);
  const rows = await q;
  return rows.map((r) => {
    const a = { ...r, lastSeen: r.lastSeen ? new Date(r.lastSeen) : null, devices: Number(r.devices) };
    return { ...a, state: accountState(a), trialEnd: trialEnd(a) };
  });
}

/** Publications (vitrines, portails de dépôt, factures envoyées), sans le contenu publié : un libellé seulement. */
export async function listPublications(d: Db, onlyUserId?: string) {
  const p = schema.publication;
  return d
    .select({
      id: p.id, userId: p.userId, kind: p.kind, slug: p.slug, expiresAt: p.expiresAt, revokedAt: p.revokedAt, createdAt: p.createdAt, updatedAt: p.updatedAt,
      label: sql<string | null>`coalesce(${p.payload}->>'number', ${p.payload}->>'title', ${p.payload}->>'shopName', ${p.payload}->>'name', ${p.payload}->>'displayName')`,
      events: sql<number>`(select count(*)::int from portal_event e where e.publication_id = ${p.id})`,
      name: schema.user.name,
      email: schema.user.email,
    })
    .from(p)
    .leftJoin(schema.user, eq(schema.user.id, p.userId))
    .where(onlyUserId ? eq(p.userId, onlyUserId) : undefined)
    .orderBy(desc(p.updatedAt))
    .limit(1000);
}

/** Revenu mensuel récurrent estimé (TTC) : mensuels × PRICE.monthly + annuels × PRICE.yearly / 12 (src/lib/account.ts). Impayés exclus. */
export function revenue(accounts: AccountRow[]) {
  const paying = accounts.filter((a) => a.state === 'active' || a.state === 'canceling');
  const monthly = paying.filter((a) => a.plan !== 'yearly').length;
  const yearly = paying.filter((a) => a.plan === 'yearly').length;
  const mrr = monthly * PRICE.monthly + (yearly * PRICE.yearly) / 12;
  return { paying: paying.length, monthly, yearly, mrr, arr: mrr * 12 };
}

/** Semaines (lundi) des 12 dernières semaines, de la plus ancienne à la plus récente. */
export function lastWeeks(n = 12): Date[] {
  const now = new Date();
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7)));
  return Array.from({ length: n }, (_, i) => new Date(monday.getTime() - (n - 1 - i) * 7 * 864e5));
}

/** Nombre par semaine (lundi UTC) pour une table et une colonne de date. */
async function weekly(d: Db, table: 'trial_request' | 'user', since: Date) {
  const rows = await d.execute<{ week: string; n: number }>(
    table === 'user'
      ? sql`select to_char(date_trunc('week', created_at), 'YYYY-MM-DD') as week, count(*)::int as n from "user" where created_at >= ${since} and coalesce(role, 'user') <> 'admin' group by 1`
      : sql`select to_char(date_trunc('week', created_at), 'YYYY-MM-DD') as week, count(*)::int as n from trial_request where created_at >= ${since} group by 1`,
  );
  return new Map(rows.rows.map((r) => [r.week, Number(r.n)]));
}

export async function weeklySignups(d: Db) {
  const weeks = lastWeeks(12);
  const [req, acc] = await Promise.all([weekly(d, 'trial_request', weeks[0]!), weekly(d, 'user', weeks[0]!)]);
  return weeks.map((w) => {
    const k = w.toISOString().slice(0, 10);
    return { week: w, requests: req.get(k) ?? 0, accounts: acc.get(k) ?? 0 };
  });
}

/** Compteurs complémentaires du tableau de bord et de la page État du système. */
export async function platformCounts(d: Db) {
  const since7 = new Date(Date.now() - 7 * 864e5);
  const [requests, emailFails, bizEmailFails, pages, backupErrors, requestsPending, expiredInvites] = await Promise.all([
    d.select({ status: schema.trialRequest.status, n: count() }).from(schema.trialRequest).groupBy(schema.trialRequest.status),
    d.select({ n: count() }).from(schema.notificationLog).where(and(eq(schema.notificationLog.channel, 'email'), eq(schema.notificationLog.status, 'failed'), gte(schema.notificationLog.createdAt, since7))),
    d.select({ n: count() }).from(schema.emailLog).where(and(eq(schema.emailLog.status, 'failed'), gte(schema.emailLog.at, since7))),
    d.select({ n: count() }).from(schema.publication).where(and(isNull(schema.publication.revokedAt), or(isNull(schema.publication.expiresAt), gt(schema.publication.expiresAt, new Date())))),
    d.select({ n: sql<number>`count(distinct ${schema.deviceHeartbeat.userId})::int` }).from(schema.deviceHeartbeat).where(and(inArray(schema.deviceHeartbeat.state, BAD_BACKUP_STATES), gte(schema.deviceHeartbeat.lastSeenAt, since7))),
    d.select({ n: count() }).from(schema.trialRequest).where(eq(schema.trialRequest.status, 'pending')),
    d.select({ n: count() }).from(schema.trialRequest).where(and(eq(schema.trialRequest.status, 'approved'), sql`${schema.trialRequest.inviteExpiresAt} < now()`)),
  ]);
  const byStatus = Object.fromEntries(requests.map((r) => [r.status, Number(r.n)])) as Record<string, number>;
  return {
    requests: byStatus,
    requestsTotal: Object.values(byStatus).reduce((a, b) => a + b, 0),
    requestsPending: Number(requestsPending[0]?.n ?? 0),
    expiredInvites: Number(expiredInvites[0]?.n ?? 0),
    /** E-mails en échec sur 7 j : notifications de compte + e-mails envoyés par les ateliers (`email_log`). */
    emailFails7: Number(emailFails[0]?.n ?? 0) + Number(bizEmailFails[0]?.n ?? 0),
    publicationsOnline: Number(pages[0]?.n ?? 0),
    backupErrors: Number(backupErrors[0]?.n ?? 0),
  };
}

/** Dernière exécution d'une tâche planifiée (écrite par l'app dans `app_setting`). */
export async function cronRuns(d: Db) {
  const rows = await d.select().from(schema.appSetting).where(inArray(schema.appSetting.key, ['cron.daily', 'cron.hourly']));
  const get = (k: string) => {
    const v = rows.find((r) => r.key === k)?.value as { at?: string; result?: unknown } | undefined;
    return v?.at ? { at: new Date(v.at), result: v.result } : null;
  };
  const daily = get('cron.daily'), hourly = get('cron.hourly');
  return {
    daily,
    hourly,
    dailyLate: !daily || Date.now() - daily.at.getTime() > 26 * 3600_000,
    hourlyLate: !hourly || Date.now() - hourly.at.getTime() > 2 * 3600_000,
  };
}

/** Comptes « métier » (hors comptes admin) — base de toutes les statistiques. */
export const customers = (rows: AccountRow[]) => rows.filter((r) => r.role !== 'admin');

export async function getAccount(d: Db, id: string) {
  return (await listAccounts(d, id))[0] ?? null;
}

/** « Safari · Mac » à partir d'un user-agent (affichage seulement). */
export function uaLabel(ua: string | null | undefined): string {
  if (!ua) return 'Appareil inconnu';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur';
  const os = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} · ${os}` : browser;
}
