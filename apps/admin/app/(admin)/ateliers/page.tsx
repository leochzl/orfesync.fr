import Link from 'next/link';
import { Download, HardDrive, Laptop, Search, Users } from 'lucide-react';
import { db } from '@/server/auth';
import { listAccounts } from '@/server/data';
import { ACCOUNT_FILTERS, filterAccounts } from '@/lib/filters';
import { PLAN, STATE, trialText, WORKSHOP } from '@/lib/account';
import { LOCAL_MODE } from '@/lib/labels';
import { Badge, Card, EmptyState, FilterTabs, Initials, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, daysUntil, fmtDate, fmtRelative } from '@/lib/utils';

export const metadata = { title: 'Ateliers' };

export default async function Accounts({ searchParams }: { searchParams: Promise<{ q?: string; statut?: string }> }) {
  const { q = '', statut = 'tous' } = await searchParams;
  const d = db();
  const all = await listAccounts(d);
  const rows = filterAccounts(all, statut, q);
  const qs = (k: string) => `/ateliers?statut=${k}`;
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader
        title="Ateliers"
        description="Comptes et abonnements. Vous voyez le compte, jamais le stock, les pièces ni les registres de l’atelier."
        actions={<Button asChild variant="outline"><a href={`/ateliers/export?statut=${encodeURIComponent(statut)}&q=${encodeURIComponent(q)}`}><Download /> Export CSV</a></Button>}
      />
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-3">
          {q ? (
            <p className="flex items-center gap-2 pb-3 text-[13.5px]"><Search className="size-4 text-muted-foreground" /> {rows.length} résultat{rows.length > 1 ? 's' : ''} pour « {q} » <Link href="/ateliers" className="font-mono text-[12px] text-primary-strong hover:underline">effacer</Link></p>
          ) : (
            <FilterTabs active={statut} items={ACCOUNT_FILTERS.map((f) => ({ key: f.key, label: f.label, href: qs(f.key), count: all.filter(f.test).length }))} />
          )}
        </div>
        {rows.length === 0 ? <EmptyState icon={<Users />} title="Aucun compte" description={q ? 'Essayez un autre nom ou une autre adresse.' : 'Aucun compte dans cette catégorie.'} /> : (
          <div className="overflow-x-auto border-t">
            <table className="w-full min-w-[960px] text-[13.5px]">
              <thead className="bg-brand-50/40 text-left">
                <tr className="[&>th]:px-4 [&>th]:py-2.5 [&>th]:font-mono [&>th]:text-[10.5px] [&>th]:font-medium [&>th]:uppercase [&>th]:tracking-[0.1em] [&>th]:text-muted-foreground">
                  <th>Atelier</th><th>Type</th><th>Statut</th><th>Essai / abonnement</th><th>Dernière activité</th><th>Appareils</th><th>Inscription</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => {
                  const st = STATE[r.state];
                  const left = daysUntil(r.trialEnd);
                  const detail =
                    r.state === 'invited' ? `Essai ${trialText(r.trialDays)} prévu`
                    : r.state === 'pending' ? `Essai ${trialText(r.trialDays)} à la 1re connexion`
                    : r.state === 'trialing' ? `Jusqu’au ${fmtDate(r.trialEnd)} · J-${left}`
                    : r.state === 'expired' ? `Fini le ${fmtDate(r.trialEnd)}`
                    : r.state === 'active' || r.state === 'canceling' || r.state === 'past_due' ? `${PLAN[r.plan ?? 'monthly'] ?? 'Mensuel'} · ${r.state === 'canceling' ? 'fin' : 'renouvellement'} ${fmtDate(r.periodEnd)}`
                    : '—';
                  return (
                    <tr key={r.id} className="row-link">
                      <td className="px-4 py-2.5">
                        <Link href={`/ateliers/${r.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
                          <Initials name={r.name} className="size-8" />
                          <span className="min-w-0"><span className="block truncate font-medium">{r.name} {r.role === 'admin' && <Badge tone="info" className="ml-1">admin</Badge>}</span><span className="block truncate text-[12px] text-muted-foreground">{r.workshopName ? `${r.workshopName} · ` : ''}{r.email}</span></span>
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-[12.5px] text-muted-foreground">{r.workshopType ? WORKSHOP[r.workshopType] ?? r.workshopType : '—'}</td>
                      <td className="px-4 py-2.5"><Badge tone={st.tone} dot>{st.label}</Badge></td>
                      <td className={cn('px-4 py-2.5 text-[12.5px] text-muted-foreground', r.state === 'trialing' && (left ?? 99) <= 7 && 'font-medium text-[oklch(0.5_0.12_65)]')}>{detail}</td>
                      <td className="px-4 py-2.5 text-[12.5px] text-muted-foreground">{r.lastSeen ? fmtRelative(r.lastSeen) : 'jamais'}</td>
                      <td className="px-4 py-2.5 text-[12.5px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5"><Laptop className="size-3.5" />{r.devices}{r.backupMode && r.backupMode !== LOCAL_MODE && <HardDrive className="ml-1.5 size-3.5 text-brand-600" aria-label="Sauvegarde automatique" />}</span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[12px] text-muted-foreground">{fmtDate(r.createdAt, 'dd/MM/yy')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
