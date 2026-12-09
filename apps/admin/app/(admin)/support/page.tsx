import Link from 'next/link';
import { desc, eq, inArray } from 'drizzle-orm';
import { LifeBuoy } from 'lucide-react';
import { schema, SUPPORT_KINDS, SUPPORT_STATUS, type SupportKind, type SupportStatus } from '@orfesync/db-server';
import { db } from '@/server/auth';
import { Badge, Card, EmptyState, FilterTabs, Initials, PageHeader } from '@/components/ui/card';
import { fmtRelative } from '@/lib/utils';

export const metadata = { title: 'Support' };

export const STATUS_TONE = { new: 'danger', open: 'warning', answered: 'primary', resolved: 'neutral' } as const;
const TABS = [
  { key: 'todo', label: 'À traiter' },
  { key: 'answered', label: 'Répondues' },
  { key: 'resolved', label: 'Résolues' },
  { key: 'all', label: 'Toutes' },
] as const;
const inTab = (tab: string, s: string) => (tab === 'all' ? true : tab === 'todo' ? s === 'new' || s === 'open' : s === tab);

export default async function Support({ searchParams }: { searchParams: Promise<{ statut?: string; type?: string }> }) {
  const { statut = 'todo', type } = await searchParams;
  const d = db();
  const rows = await d.select({ t: schema.supportTicket, name: schema.user.name, email: schema.user.email })
    .from(schema.supportTicket).innerJoin(schema.user, eq(schema.user.id, schema.supportTicket.userId))
    .orderBy(desc(schema.supportTicket.updatedAt)).limit(500);
  const firsts = rows.length
    ? await d.select({ ticketId: schema.supportMessage.ticketId, body: schema.supportMessage.body, author: schema.supportMessage.author, at: schema.supportMessage.createdAt })
      .from(schema.supportMessage).where(inArray(schema.supportMessage.ticketId, rows.map((r) => r.t.id))).orderBy(desc(schema.supportMessage.createdAt))
    : [];
  const last = new Map<string, (typeof firsts)[number]>();
  for (const m of firsts) if (!last.has(m.ticketId)) last.set(m.ticketId, m);
  const byType = type && type in SUPPORT_KINDS ? rows.filter((r) => r.t.kind === type) : rows;
  const shown = byType.filter((r) => inTab(statut, r.t.status));
  const q = (k: string) => `/support?statut=${k}${type ? `&type=${type}` : ''}`;

  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="Support" description="Problèmes, questions et idées envoyés depuis l’app (Aide & contact). Votre réponse s’affiche dans l’app et part par e-mail." />
      <div className="mb-3 flex flex-wrap gap-2 text-[13px]">
        {[['', 'Tous types'], ...Object.entries(SUPPORT_KINDS).map(([k, v]) => [k, v.short])].map(([k, l]) => (
          <Link key={k} href={`/support?statut=${statut}${k ? `&type=${k}` : ''}`} className={`border px-2.5 py-1 ${(type ?? '') === k ? 'border-brand-600 bg-brand-50 text-brand-800' : 'text-muted-foreground hover:text-foreground'}`}>{l}</Link>
        ))}
      </div>
      <Card>
        <div className="px-4 pt-3">
          <FilterTabs active={statut} items={TABS.map((t) => ({ key: t.key, label: t.label, href: q(t.key), count: byType.filter((r) => inTab(t.key, r.t.status)).length }))} />
        </div>
        {shown.length === 0 ? (
          <EmptyState icon={<LifeBuoy />} title="Rien ici" description={statut === 'todo' ? 'Toutes les demandes ont une réponse.' : undefined} />
        ) : (
          <ul className="divide-y border-t">
            {shown.map(({ t, name, email }) => {
              const m = last.get(t.id);
              return (
                <li key={t.id}>
                  <Link href={`/support/${t.id}`} className="flex flex-wrap items-start gap-4 px-5 py-4 hover:bg-brand-50/50">
                    <Initials name={name} />
                    <div className="min-w-64 flex-1">
                      <p className="flex flex-wrap items-center gap-2">
                        {t.adminUnread && <span className="size-2 rounded-full bg-danger" aria-label="Non lu" />}
                        <span className={t.adminUnread ? 'font-semibold' : 'font-medium'}>{t.subject}</span>
                        <Badge tone={STATUS_TONE[t.status as SupportStatus]} dot>{SUPPORT_STATUS[t.status as SupportStatus]?.admin ?? t.status}</Badge>
                        <Badge>{SUPPORT_KINDS[t.kind as SupportKind]?.short ?? t.kind}</Badge>
                      </p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">#{t.number} · {name} · {email}</p>
                      {m && <p className="mt-1.5 line-clamp-2 max-w-3xl text-[13px] text-foreground/80">{m.author === 'admin' ? 'Vous : ' : ''}{m.body}</p>}
                    </div>
                    <span className="font-mono text-[11.5px] text-muted-foreground">{fmtRelative(t.updatedAt)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
