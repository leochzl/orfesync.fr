import Link from 'next/link';
import { desc } from 'drizzle-orm';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, CircleAlert, Clock3, Inbox, KeyRound, MailWarning, ShieldAlert, Users } from 'lucide-react';
import { schema } from '@orfesync/db-server';
import { db } from '@/server/auth';
import { cronRuns, customers, listAccounts, platformCounts, revenue, weeklySignups } from '@/server/data';
import { PRICE, REQUEST_STATE, requestState, trialText, type AccountState } from '@/lib/account';
import { Badge, Card, CardBody, CardHeader, Initials, PageHeader, SectionTitle, Stat } from '@/components/ui/card';
import { ColumnChart, Funnel, SegmentedBar, SERIES } from '@/components/charts';
import { LOCAL_MODE } from '@/lib/labels';
import { daysUntil, euros, fmtRelative, num, pct, plural } from '@/lib/utils';

export const metadata = { title: 'Tableau de bord' };

export default async function Dashboard() {
  const d = db();
  const now = Date.now();
  const [all, counts, weeks, crons, recent] = await Promise.all([
    listAccounts(d),
    platformCounts(d),
    weeklySignups(d),
    cronRuns(d),
    d.select().from(schema.trialRequest).orderBy(desc(schema.trialRequest.createdAt)).limit(5),
  ]);
  const rows = customers(all);
  const rev = revenue(rows);
  const by = (s: AccountState[]) => rows.filter((r) => s.includes(r.state));
  const withPassword = rows.filter((r) => r.hasPassword);
  const active7 = withPassword.filter((r) => r.lastSeen && now - r.lastSeen.getTime() < 7 * 864e5).length;
  const active30 = withPassword.filter((r) => r.lastSeen && now - r.lastSeen.getTime() < 30 * 864e5).length;
  const new30 = rows.filter((r) => now - r.createdAt.getTime() < 30 * 864e5).length;
  const prev30 = rows.filter((r) => now - r.createdAt.getTime() >= 30 * 864e5 && now - r.createdAt.getTime() < 60 * 864e5).length;
  const usingApp = withPassword.filter((r) => r.devices > 0).length;
  const autoBackup = rows.filter((r) => r.backupMode && r.backupMode !== LOCAL_MODE).length;
  const converted = rows.filter((r) => r.stripeSubscriptionId || ['active', 'canceling', 'past_due'].includes(r.state)).length;
  const trialsEnded = converted + by(['expired']).length;
  const ending = by(['trialing']).filter((r) => (daysUntil(r.trialEnd) ?? 99) <= 7).sort((a, b) => a.trialEnd!.getTime() - b.trialEnd!.getTime());
  const pastDue = by(['past_due']);
  const invitedStale = by(['invited']).filter((r) => now - r.createdAt.getTime() > 7 * 864e5);

  const todo = [
    counts.requestsPending && { icon: <Inbox />, label: plural(counts.requestsPending, 'demande d’essai à traiter', 'demandes d’essai à traiter'), href: '/demandes', tone: 'danger' },
    pastDue.length && { icon: <CircleAlert />, label: plural(pastDue.length, 'impayé', 'impayés'), href: '/abonnements', tone: 'danger' },
    ending.length && { icon: <CalendarClock />, label: plural(ending.length, 'essai se termine sous 7 jours', 'essais se terminent sous 7 jours'), href: '/ateliers?statut=fin-essai', tone: 'warning' },
    counts.expiredInvites && { icon: <Clock3 />, label: plural(counts.expiredInvites, 'invitation expirée', 'invitations expirées'), href: '/demandes?statut=expired', tone: 'warning' },
    invitedStale.length && { icon: <KeyRound />, label: `${plural(invitedStale.length, 'compte invité', 'comptes invités')} sans mot de passe depuis 7 j`, href: '/ateliers?statut=invited', tone: 'warning' },
    counts.emailFails7 && { icon: <MailWarning />, label: plural(counts.emailFails7, 'e-mail en échec (7 j)', 'e-mails en échec (7 j)'), href: '/etat', tone: 'warning' },
    counts.backupErrors && { icon: <ShieldAlert />, label: plural(counts.backupErrors, 'compte avec une sauvegarde en erreur', 'comptes avec une sauvegarde en erreur'), href: '/etat', tone: 'warning' },
    (crons.dailyLate || crons.hourlyLate) && { icon: <AlertTriangle />, label: 'Tâches planifiées en retard', href: '/etat', tone: 'warning' },
  ].filter(Boolean) as { icon: React.ReactNode; label: string; href: string; tone: 'danger' | 'warning' }[];

  const deltaNew = prev30 ? Math.round(((new30 - prev30) / prev30) * 100) : null;
  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader eyebrow={format(new Date(), 'EEEE d MMMM yyyy', { locale: fr })} title="Tableau de bord" description="Comptes, abonnements et usage. Le stock, les pièces et les registres des ateliers restent sur leurs appareils : ils ne sont pas visibles ici." />

      {/* Revenus + indicateurs clés */}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]">
        <Card className="flex flex-col justify-between p-5">
          <div>
            <p className="text-[13px] font-medium text-foreground/80">Revenu mensuel récurrent</p>
            <p className="mt-3 text-[52px] font-medium leading-none tracking-[-0.04em]">{euros(rev.mrr)}</p>
            <p className="mt-2 text-[13px] text-muted-foreground">soit {euros(rev.arr)} par an · TTC, estimé</p>
          </div>
          <div className="mt-5 grid grid-cols-2 border-t pt-4 text-[13px]">
            <div><p className="text-muted-foreground">Mensuels</p><p className="mt-0.5 font-mono">{num(rev.monthly)} × {PRICE.monthly} €</p></div>
            <div><p className="text-muted-foreground">Annuels</p><p className="mt-0.5 font-mono">{num(rev.yearly)} × {PRICE.yearly} €</p></div>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat label="Ateliers abonnés" value={num(rev.paying)} hint={pastDue.length ? `+ ${plural(pastDue.length, 'impayé', 'impayés')}` : 'payants, à jour'} href="/abonnements" />
          <Stat label="En essai" value={num(by(['trialing']).length)} hint={`+ ${num(by(['pending', 'invited']).length)} pas encore connectés`} href="/ateliers?statut=trialing" />
          <Stat label="Conversion" value={`${pct(converted, trialsEnded)} %`} hint={trialsEnded ? `essai → payant, sur ${plural(trialsEnded, 'essai terminé', 'essais terminés')}` : 'aucun essai terminé'} />
          <Stat label="Demandes en attente" value={num(counts.requestsPending)} tone={counts.requestsPending ? 'danger' : undefined} icon={counts.requestsPending ? <Inbox /> : undefined} hint={`${num(counts.requestsTotal)} reçues au total`} href="/demandes" />
          <Stat label="Actifs sur 7 j" value={num(active7)} hint={`${pct(active7, withPassword.length)} % des comptes · ${num(active30)} sur 30 j`} />
          <Stat label="Nouveaux comptes" value={num(new30)} delta={deltaNew !== null ? { value: `${deltaNew > 0 ? '+' : ''}${deltaNew} %`, good: deltaNew >= 0 } : null} hint="sur 30 jours, vs 30 j précédents" href="/ateliers" />
          <Stat label="Utilisent l’app" value={`${pct(usingApp, withPassword.length)} %`} hint={`${num(usingApp)} sur ${plural(withPassword.length, 'compte activé', 'comptes activés')} (appareil vu)`} />
          <Stat label="Sauvegarde auto" value={`${pct(autoBackup, usingApp)} %`} hint={`${plural(autoBackup, 'compte', 'comptes')} (cloud, Drive, OneDrive, Nextcloud)`} />
        </div>
      </div>

      {/* À traiter */}
      <section className="mt-8">
        <SectionTitle>À traiter</SectionTitle>
        {todo.length === 0 ? (
          <Card className="flex items-center gap-3 px-5 py-4 text-[14px]"><CheckCircle2 className="size-5 text-success" /> Rien d’urgent. Tout est à jour.</Card>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {todo.map((t) => (
              <Link key={t.label} href={t.href} className="group flex items-center gap-3 border bg-surface px-4 py-3 text-[13.5px] shadow-sheet transition-colors hover:border-brand-200 hover:bg-brand-50/40">
                <span className={t.tone === 'danger' ? 'text-danger [&_svg]:size-4.5' : 'text-[oklch(0.55_0.13_65)] [&_svg]:size-4.5'}>{t.icon}</span>
                <span className="flex-1">{t.label}</span>
                <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Graphiques */}
      <section className="mt-8 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Demandes et comptes par semaine" description="12 dernières semaines" />
          <CardBody>
            <ColumnChart
              caption="Demandes d’essai et comptes créés par semaine"
              series={[{ label: 'Demandes d’essai', color: SERIES[0] }, { label: 'Comptes créés', color: SERIES[1] }]}
              data={weeks.map((w) => ({ label: format(w.week, 'd/MM'), long: `Semaine du ${format(w.week, 'd MMMM', { locale: fr })}`, values: [w.requests, w.accounts] }))}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Entonnoir" description="De la demande à l’abonnement, depuis le début" />
          <CardBody>
            <Funnel
              caption="Entonnoir d’acquisition"
              steps={[
                { label: 'Demandes et invitations', value: counts.requestsTotal },
                { label: 'Invités', value: (counts.requests.approved ?? 0) + (counts.requests.converted ?? 0) },
                { label: 'Comptes activés', value: withPassword.length, hint: 'mot de passe choisi' },
                { label: 'Utilisent l’app', value: usingApp, hint: 'au moins un appareil actif' },
                { label: 'Abonnés', value: converted },
              ]}
            />
          </CardBody>
        </Card>
      </section>

      <section className="mt-5">
        <Card>
          <CardHeader title="Répartition des comptes" description={`${plural(rows.length, 'compte', 'comptes')} hors admin`} />
          <CardBody>
            <SegmentedBar
              caption="Comptes par statut"
              parts={[
                { label: 'Abonnés', value: by(['active', 'canceling']).length, color: '#2ba162' },
                { label: 'En essai', value: by(['trialing']).length, color: '#86262e' },
                { label: 'Invités / pas connectés', value: by(['invited', 'pending']).length, color: '#f7d0ce', ink: 'dark' },
                { label: 'Impayés', value: by(['past_due']).length, color: '#e29936', ink: 'dark' },
                { label: 'Essai fini / lecture seule', value: by(['expired', 'read_only']).length, color: '#c9bfb8', ink: 'dark' },
                { label: 'Suspendus', value: by(['suspended']).length, color: '#db4241' },
              ]}
            />
          </CardBody>
        </Card>
      </section>

      {/* Listes */}
      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Essais qui se terminent" description="Dans les 7 prochains jours" action={<Link href="/ateliers?statut=fin-essai" className="font-mono text-[12px] text-primary-strong hover:underline">Tout voir</Link>} />
          {ending.length === 0 ? <CardBody className="text-[13.5px] text-muted-foreground">Aucun essai ne se termine cette semaine.</CardBody> : (
            <ul className="divide-y border-t">
              {ending.slice(0, 6).map((r) => {
                const left = daysUntil(r.trialEnd) ?? 0;
                return (
                  <li key={r.id}>
                    <Link href={`/ateliers/${r.id}`} className="row-link flex items-center gap-3 px-5 py-2.5 text-[13.5px]">
                      <Initials name={r.name} className="size-8" />
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.name}</span><span className="block truncate text-[12px] text-muted-foreground">{r.lastSeen ? `actif ${fmtRelative(r.lastSeen)}` : 'jamais vu'}</span></span>
                      <Badge tone={left <= 2 ? 'danger' : 'warning'}>{left <= 0 ? 'aujourd’hui' : `J-${left}`}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Dernières demandes" action={<Link href="/demandes" className="font-mono text-[12px] text-primary-strong hover:underline">Tout voir</Link>} />
          {recent.length === 0 ? <CardBody className="text-[13.5px] text-muted-foreground">Aucune demande pour l’instant.</CardBody> : (
            <ul className="divide-y border-t">
              {recent.map((r) => {
                const st = REQUEST_STATE[requestState(r)];
                return (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-[13.5px]">
                    <Initials name={`${r.firstName} ${r.lastName}`} className="size-8" />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.firstName} {r.lastName}</span><span className="block truncate text-[12px] text-muted-foreground">{r.email} · {fmtRelative(r.createdAt)}{r.trialDays ? ` · essai ${trialText(r.trialDays)}` : ''}</span></span>
                    <Badge tone={st.tone} dot>{st.label}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>
      <p className="mt-6 flex items-center gap-1.5 text-[12px] text-muted-foreground"><Users className="size-3.5" /> Statistiques hors comptes admin. MRR = abonnements à jour (mensuel {PRICE.monthly} €, annuel {PRICE.yearly} € / 12), TTC.</p>
    </div>
  );
}
