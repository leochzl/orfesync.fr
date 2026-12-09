import Link from 'next/link';
import { desc } from 'drizzle-orm';
import { Inbox, MapPin, NotebookPen } from 'lucide-react';
import { schema, getSettings } from '@orfesync/db-server';
import { db } from '@/server/auth';
import { WORKSHOP, REQUEST_STATE, requestState, trialText, type RequestState } from '@/lib/account';
import { Badge, Card, EmptyState, FilterTabs, Initials, PageHeader } from '@/components/ui/card';
import { RequestActions } from '@/components/request-actions';
import { fmtDate, fmtRelative } from '@/lib/utils';

export const metadata = { title: 'Demandes d’essai' };

const TABS: { key: RequestState | 'all'; label: string }[] = [
  { key: 'pending', label: 'En attente' },
  { key: 'approved', label: 'Invitées' },
  { key: 'expired', label: 'Invitation expirée' },
  { key: 'converted', label: 'Comptes créés' },
  { key: 'rejected', label: 'Refusées' },
  { key: 'all', label: 'Toutes' },
];

export default async function Requests({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { statut = 'pending' } = await searchParams;
  const d = db();
  const [rows, settings] = await Promise.all([d.select().from(schema.trialRequest).orderBy(desc(schema.trialRequest.createdAt)).limit(1000), getSettings(d)]);
  const withState = rows.map((r) => ({ ...r, state: requestState(r) }));
  const shown = statut === 'all' ? withState : withState.filter((r) => r.state === statut);
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader
        title="Demandes d’essai"
        description={`Approuver envoie une invitation par e-mail (lien valable ${settings['invite.validityDays']} jours). L’essai — durée au choix — démarre à la première connexion.`}
      />
      <Card>
        <div className="px-4 pt-3">
          <FilterTabs active={statut} items={TABS.map((t) => ({ key: t.key, label: t.label, href: `/demandes?statut=${t.key}`, count: t.key === 'all' ? withState.length : withState.filter((r) => r.state === t.key).length }))} />
        </div>
        {shown.length === 0 ? <EmptyState icon={<Inbox />} title="Aucune demande ici" description={statut === 'pending' ? 'Tout est traité.' : undefined} /> : (
          <ul className="divide-y border-t">
            {shown.map((r) => {
              const st = REQUEST_STATE[r.state];
              return (
                <li key={r.id} className="flex flex-wrap items-start gap-4 px-5 py-4">
                  <Initials name={`${r.firstName} ${r.lastName}`} />
                  <div className="min-w-64 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {r.userId ? <Link href={`/ateliers/${r.userId}`} className="hover:underline">{r.firstName} {r.lastName}</Link> : <span>{r.firstName} {r.lastName}</span>}
                      <Badge tone={st.tone} dot>{st.label}</Badge>
                      {r.source === 'admin' && <Badge>ajouté par l’admin</Badge>}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
                      {r.workshopName && <><span className="font-medium text-foreground/80">{r.workshopName}</span>·</>}<span>{r.email}</span>·<span>{WORKSHOP[r.workshopType] ?? r.workshopType}</span>
                      {r.city && <><span>·</span><span className="inline-flex items-center gap-1"><MapPin className="size-3" />{r.city}</span></>}
                      {r.source && r.source !== 'admin' && <><span>·</span><span>via {r.source.startsWith('admin:') ? 'l’admin' : r.source}</span></>}
                    </p>
                    {r.message && <p className="mt-2 max-w-2xl border-l-2 border-brand-200 bg-brand-50/50 px-3 py-2 text-[13px]">{r.message}</p>}
                    {r.adminNote && <p className="mt-2 flex max-w-2xl items-start gap-1.5 text-[12.5px] text-brand-800"><NotebookPen className="mt-0.5 size-3.5 shrink-0" />{r.adminNote}</p>}
                    <p className="mt-1.5 font-mono text-[11.5px] text-muted-foreground">
                      Reçue {fmtRelative(r.createdAt)}
                      {r.trialDays && r.state !== 'pending' && ` · essai ${trialText(r.trialDays)}`}
                      {r.inviteExpiresAt && r.state === 'approved' && ` · lien valable jusqu’au ${fmtDate(r.inviteExpiresAt)}`}
                      {r.inviteExpiresAt && r.state === 'expired' && ` · lien expiré le ${fmtDate(r.inviteExpiresAt)}`}
                    </p>
                  </div>
                  {r.state !== 'converted' && <RequestActions id={r.id} name={r.firstName} state={r.state} trialDays={r.trialDays} defaultTrialDays={settings['trial.defaultDays']} note={r.adminNote} />}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
