import { and, count, eq, ne } from 'drizzle-orm';
import { schema, getSettings } from '@orfesync/db-server';
import { db, requireAdmin } from '@/server/auth';
import { cronRuns } from '@/server/data';
import { AdminShell } from '@/components/admin-shell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  const d = db();
  const [[pending], [support], settings, crons] = await Promise.all([
    d.select({ n: count() }).from(schema.trialRequest).where(eq(schema.trialRequest.status, 'pending')),
    d.select({ n: count() }).from(schema.supportTicket).where(and(eq(schema.supportTicket.adminUnread, true), ne(schema.supportTicket.status, 'resolved'))).catch(() => [{ n: 0 }]),
    getSettings(d),
    cronRuns(d),
  ]);
  const health = Number(crons.dailyLate) + Number(crons.hourlyLate);
  return (
    <AdminShell email={me.email} badges={{ requests: Number(pending?.n ?? 0), support: Number(support?.n ?? 0), health }} defaultTrialDays={settings['trial.defaultDays']}>
      {children}
    </AdminShell>
  );
}
