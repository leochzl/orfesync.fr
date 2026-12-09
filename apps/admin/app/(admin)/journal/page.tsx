import Link from 'next/link';
import { desc, inArray, like, or } from 'drizzle-orm';
import { ScrollText } from 'lucide-react';
import { schema } from '@orfesync/db-server';
import { db } from '@/server/auth';
import { AUDIT_GROUPS, auditLabel } from '@/lib/account';
import { Card, EmptyState, FilterTabs, PageHeader } from '@/components/ui/card';
import { fmtDate } from '@/lib/utils';

export const metadata = { title: 'Journal' };

/** Résumé lisible du `payload` (e-mail, durée…), sans tout afficher. */
function summary(p: unknown): string {
  if (!p || typeof p !== 'object') return '';
  const o = p as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof o.email === 'string') parts.push(o.email);
  if (typeof o.trialDays === 'number') parts.push(`essai ${o.trialDays} j`);
  if (typeof o.days === 'number') parts.push(`${o.days} j`);
  if (o.emailSent === false || typeof o.emailError === 'string') parts.push('e-mail non envoyé');
  if (typeof o.title === 'string') parts.push(`« ${o.title} »`);
  if (typeof o.rows === 'number') parts.push(`${o.rows} lignes`);
  return parts.join(' · ');
}

export default async function Journal({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type = 'tous' } = await searchParams;
  const d = db();
  const group = AUDIT_GROUPS.find((g) => g.key === type);
  const rows = await d.select().from(schema.adminAudit)
    .where(group ? or(...group.prefixes.map((p) => like(schema.adminAudit.action, `${p}%`))) : undefined)
    .orderBy(desc(schema.adminAudit.createdAt)).limit(300);
  const ids = [...new Set(rows.flatMap((r) => [r.adminId, r.targetUserId]).filter((x): x is string => !!x && x !== 'system'))];
  const people = ids.length ? await d.select({ id: schema.user.id, name: schema.user.name, email: schema.user.email }).from(schema.user).where(inArray(schema.user.id, ids)) : [];
  const who = new Map(people.map((p) => [p.id, p]));
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="Journal" description="Toutes les actions effectuées depuis l’admin, et les envois automatiques notables." />
      <Card>
        <div className="px-4 pt-3">
          <FilterTabs active={type} items={[{ key: 'tous', label: 'Tout', href: '/journal' }, ...AUDIT_GROUPS.map((g) => ({ key: g.key, label: g.label, href: `/journal?type=${g.key}` }))]} />
        </div>
        {rows.length === 0 ? <EmptyState icon={<ScrollText />} title="Aucune action" /> : (
          <ul className="divide-y border-t">
            {rows.map((r) => {
              const target = r.targetUserId ? who.get(r.targetUserId) : null;
              const by = r.adminId === 'system' ? 'système' : who.get(r.adminId)?.email ?? 'admin supprimé';
              const extra = summary(r.payload);
              return (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-5 py-2.5 text-[13.5px]">
                  <span className="w-28 shrink-0 font-mono text-[11.5px] text-muted-foreground">{fmtDate(r.createdAt, 'dd/MM/yy HH:mm')}</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{auditLabel(r.action)}</span>
                    {target && <> · <Link href={`/ateliers/${target.id}`} className="text-primary-strong hover:underline">{target.name}</Link></>}
                    {extra && <span className="text-muted-foreground"> · {extra}</span>}
                  </span>
                  <span className="text-[12px] text-muted-foreground">{by}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
