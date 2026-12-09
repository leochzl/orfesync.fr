import Link from 'next/link';
import { CreditCard, ExternalLink } from 'lucide-react';
import { db } from '@/server/auth';
import { customers, listAccounts, revenue, type AccountRow } from '@/server/data';
import { PLAN, PRICE, STATE } from '@/lib/account';
import { Badge, Card, CardHeader, EmptyState, Initials, PageHeader, Stat } from '@/components/ui/card';
import { daysUntil, euros, fmtDate, num } from '@/lib/utils';

export const metadata = { title: 'Abonnements' };

function Rows({ rows, empty, extra }: { rows: AccountRow[]; empty: string; extra?: (r: AccountRow) => React.ReactNode }) {
  if (!rows.length) return <p className="border-t px-5 py-4 text-[13.5px] text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y border-t">
      {rows.map((r) => {
        const st = STATE[r.state];
        return (
          <li key={r.id} className="row-link flex flex-wrap items-center gap-3 px-5 py-2.5 text-[13.5px]">
            <Link href={`/ateliers/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3 after:absolute after:inset-0">
              <Initials name={r.name} className="size-8" />
              <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="block truncate text-[12px] text-muted-foreground">{r.email}</span></span>
            </Link>
            <span className="font-mono text-[12px] text-muted-foreground">{PLAN[r.plan ?? 'monthly'] ?? '—'} · {r.plan === 'yearly' ? `${PRICE.yearly} €/an` : `${PRICE.monthly} €/mois`}</span>
            {extra?.(r)}
            <Badge tone={st.tone} dot>{st.label}</Badge>
            {r.stripeCustomerId && <a href={`https://dashboard.stripe.com/customers/${r.stripeCustomerId}`} target="_blank" rel="noreferrer" className="relative z-10 grid size-8 place-items-center text-muted-foreground hover:text-brand-600" title="Ouvrir dans Stripe" aria-label="Ouvrir dans Stripe"><ExternalLink className="size-3.5" /></a>}
          </li>
        );
      })}
    </ul>
  );
}

export default async function Subscriptions() {
  const rows = customers(await listAccounts(db()));
  const rev = revenue(rows);
  const pastDue = rows.filter((r) => r.state === 'past_due');
  const canceling = rows.filter((r) => r.state === 'canceling').sort((a, b) => (a.periodEnd?.getTime() ?? 0) - (b.periodEnd?.getTime() ?? 0));
  const paying = rows.filter((r) => r.state === 'active' || r.state === 'canceling');
  const renewals = rows.filter((r) => r.state === 'active' && (daysUntil(r.periodEnd) ?? 99) <= 30).sort((a, b) => (a.periodEnd?.getTime() ?? 0) - (b.periodEnd?.getTime() ?? 0));
  const lost = rows.filter((r) => r.state === 'read_only' && r.stripeSubscriptionId);
  const renewalsAmount = renewals.reduce((s, r) => s + (r.plan === 'yearly' ? PRICE.yearly : PRICE.monthly), 0);
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="Abonnements" description="Vue de lecture : remboursements, factures et changements de carte se gèrent dans Stripe (lien sur chaque ligne)." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="MRR estimé" value={euros(rev.mrr)} hint={`ARR ${euros(rev.arr)} · TTC`} />
        <Stat label="Ateliers abonnés" value={num(rev.paying)} hint={`${num(rev.monthly)} × ${PRICE.monthly} €/mois · ${num(rev.yearly)} × ${PRICE.yearly} €/an`} />
        <Stat label="Impayés" value={num(pastDue.length)} tone={pastDue.length ? 'danger' : undefined} icon={pastDue.length ? <CreditCard /> : undefined} hint="paiement refusé, relances Stripe en cours" />
        <Stat label="Résiliations programmées" value={num(canceling.length)} tone={canceling.length ? 'warning' : undefined} hint={`${num(lost.length)} abonnement${lost.length > 1 ? 's' : ''} déjà terminé${lost.length > 1 ? 's' : ''}`} />
      </div>
      {paying.length + pastDue.length + lost.length === 0 ? (
        <Card className="mt-5"><EmptyState icon={<CreditCard />} title="Aucun abonnement pour l’instant" description="Les abonnements apparaissent ici dès le premier paiement Stripe." /></Card>
      ) : (
        <div className="mt-5 space-y-5">
          <Card><CardHeader title="Impayés" description="À relancer gentiment si la situation dure (la carte a peut-être expiré)." /><Rows rows={pastDue} empty="Aucun impayé." /></Card>
          <Card><CardHeader title="Résiliations programmées" description="Accès complet jusqu’à la fin de la période payée." /><Rows rows={canceling} empty="Aucune résiliation en cours." extra={(r) => <span className="text-[12px] text-muted-foreground">fin le {fmtDate(r.periodEnd)}</span>} /></Card>
          <Card><CardHeader title="Renouvellements sous 30 jours" description={renewals.length ? `${euros(renewalsAmount)} TTC attendus` : undefined} /><Rows rows={renewals} empty="Aucun renouvellement dans les 30 jours." extra={(r) => <span className="text-[12px] text-muted-foreground">le {fmtDate(r.periodEnd)}</span>} /></Card>
          <Card><CardHeader title="Tous les abonnés" description={`${paying.length} compte${paying.length > 1 ? 's' : ''}`} /><Rows rows={paying} empty="Aucun abonné." extra={(r) => <span className="text-[12px] text-muted-foreground">jusqu’au {fmtDate(r.periodEnd)}</span>} /></Card>
          {lost.length > 0 && <Card><CardHeader title="Abonnements terminés" description="Comptes passés en lecture seule après un abonnement." /><Rows rows={lost} empty="" /></Card>}
        </div>
      )}
    </div>
  );
}
