import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asc, desc, eq } from 'drizzle-orm';
import { ArrowLeft, CheckCircle2, RotateCcw } from 'lucide-react';
import { schema, SUPPORT_KINDS, SUPPORT_STATUS, type SupportKind, type SupportStatus } from '@orfesync/db-server';
import { db } from '@/server/auth';
import { markTicketSeen, setTicketStatus } from '@/server/actions';
import { ActionButton } from '@/components/action-button';
import { SupportReplyForm } from '@/components/support-reply';
import { Badge, Card, CardBody, CardHeader, KeyValue, PageHeader } from '@/components/ui/card';
import { cn, fmtDate, fmtRelative } from '@/lib/utils';
import { STATUS_TONE } from '../page';

export const metadata = { title: 'Demande de support' };

const CONTEXT_LABEL: Record<string, string> = {
  screen: 'Écran', appVersion: 'Version', platform: 'Système', userAgent: 'Navigateur', viewport: 'Fenêtre', language: 'Langue',
  online: 'En ligne', standalone: 'App installée', storage: 'Sauvegarde', lastBackupAt: 'Dernière sauvegarde', timezone: 'Fuseau',
};

export default async function Ticket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = db();
  const [row] = await d.select({ t: schema.supportTicket, name: schema.user.name, email: schema.user.email, createdAt: schema.user.createdAt })
    .from(schema.supportTicket).innerJoin(schema.user, eq(schema.user.id, schema.supportTicket.userId)).where(eq(schema.supportTicket.id, id));
  if (!row) notFound();
  await markTicketSeen(id);
  const { t } = row;
  const [messages, others, [ent]] = await Promise.all([
    d.select().from(schema.supportMessage).where(eq(schema.supportMessage.ticketId, id)).orderBy(asc(schema.supportMessage.createdAt)),
    d.select({ id: schema.supportTicket.id, number: schema.supportTicket.number, subject: schema.supportTicket.subject, status: schema.supportTicket.status }).from(schema.supportTicket).where(eq(schema.supportTicket.userId, t.userId)).orderBy(desc(schema.supportTicket.createdAt)).limit(10),
    d.select().from(schema.entitlement).where(eq(schema.entitlement.userId, t.userId)),
  ]);
  const ctx = t.context ?? {};
  const status = t.status as SupportStatus;

  return (
    <div className="mx-auto max-w-[1280px]">
      <Link href="/support" className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Support</Link>
      <PageHeader
        eyebrow={`Demande #${t.number} · ${SUPPORT_KINDS[t.kind as SupportKind]?.short ?? t.kind}`}
        title={t.subject}
        description={<span className="flex flex-wrap items-center gap-2"><Badge tone={STATUS_TONE[status]} dot>{SUPPORT_STATUS[status]?.admin ?? t.status}</Badge> ouverte {fmtRelative(t.createdAt)}</span>}
        actions={status === 'resolved'
          ? <ActionButton action={setTicketStatus.bind(null, id, 'open')} label="Rouvrir" icon={<RotateCcw />} success="Demande rouverte" />
          : <ActionButton action={setTicketStatus.bind(null, id, 'resolved')} label="Marquer résolue" icon={<CheckCircle2 />} success="Demande résolue" />}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          {messages.map((m) => (
            <Card key={m.id} className={cn('p-5', m.author === 'admin' ? 'ml-8 border-brand-200 bg-brand-50/60' : 'mr-8')}>
              <p className="mb-2 text-[12px] text-muted-foreground">{m.author === 'admin' ? `Équipe (${m.adminEmail ?? 'admin'})` : row.name} · {fmtDate(m.createdAt, 'd MMM yyyy, HH:mm')}</p>
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{m.body}</p>
            </Card>
          ))}
          <Card className="p-5">
            <SupportReplyForm ticketId={id} firstName={(row.name ?? '').split(' ')[0] ?? ''} />
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title={row.name} description={row.email} />
            <CardBody>
              <KeyValue items={[
                ['Compte créé', fmtDate(row.createdAt)],
                ['Abonnement', ent?.status ?? '—'],
              ]} />
              <Link href={`/ateliers/${t.userId}`} className="mt-3 inline-block text-[13px] font-medium text-primary-strong hover:underline">Fiche du compte →</Link>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Contexte technique" description="Joint par l’app : technique uniquement, sans donnée de l’atelier." />
            <CardBody>
              {Object.keys(ctx).length ? <KeyValue items={Object.entries(ctx).map(([k, v]) => [CONTEXT_LABEL[k] ?? k, <span key={k} className="break-all font-mono text-[12px]">{k === 'lastBackupAt' && v ? fmtRelative(String(v)) : String(v)}</span>])} /> : <p className="text-[13px] text-muted-foreground">Non joint.</p>}
            </CardBody>
          </Card>
          {others.length > 1 && (
            <Card>
              <CardHeader title="Ses autres demandes" />
              <ul className="divide-y border-t text-[13px]">
                {others.filter((o) => o.id !== id).map((o) => (
                  <li key={o.id}><Link href={`/support/${o.id}`} className="flex items-center gap-2 px-5 py-2.5 hover:bg-brand-50/50"><span className="font-mono text-muted-foreground">#{o.number}</span><span className="min-w-0 flex-1 truncate">{o.subject}</span><Badge tone={STATUS_TONE[o.status as SupportStatus]}>{SUPPORT_STATUS[o.status as SupportStatus]?.admin}</Badge></Link></li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
