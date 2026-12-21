import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, desc, eq, gt, gte, or } from 'drizzle-orm';
import {
  ArrowLeft, CreditCard, Download, Gift, ExternalLink, Globe, HardDrive, KeyRound, LogOut, Mail, MailPlus, Monitor, NotebookPen, PauseCircle, PlayCircle, ScrollText, ShieldCheck, Trash2, UserRound, Zap,
} from 'lucide-react';
import { referralStats, referralUrl, schema } from '@orfesync/db-server';
import { db, requireAdmin } from '@/server/auth';
import { BAD_BACKUP_STATES, getAccount, listPublications, uaLabel } from '@/server/data';
import { deleteNote, deleteUser, resendAccountInvite, sendPasswordReset, setEntitlement, setOffer, setPublicationRevoked, signOutUser } from '@/server/actions';
import { auditLabel, PLAN, STATE, trialText, WORKSHOP } from '@/lib/account';
import { kindLabel, PUBLICATION_STATUS, publicationStatus, publicationTitle, publicUrl } from '@/lib/publications';
import { Badge, Card, CardBody, CardHeader, EmptyState, Initials, KeyValue } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ActionButton } from '@/components/action-button';
import { TrialDialog } from '@/components/trial-dialog';
import { EditAccountDialog, NoteForm, ReferralForm } from '@/components/forms';
import { WEB_URL } from '@/lib/urls';
import { daysUntil, fmtDate, fmtRelative } from '@/lib/utils';
import { accountEmailLabel, SYNC_MODE, SYNC_STATE, workshopEmailLabel } from '@/lib/labels';

export const metadata = { title: 'Fiche atelier' };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireAdmin();
  const d = db();
  const a = await getAccount(d, id);
  if (!a) notFound();
  const since30 = new Date(Date.now() - 30 * 864e5);
  const [sessions, devices, publications, accountMails, notes, audit, requests, workshopMails] = await Promise.all([
    d.select().from(schema.session).where(and(eq(schema.session.userId, id), gt(schema.session.expiresAt, new Date()))).orderBy(desc(schema.session.updatedAt)).limit(8),
    d.select().from(schema.deviceHeartbeat).where(eq(schema.deviceHeartbeat.userId, id)).orderBy(desc(schema.deviceHeartbeat.lastSeenAt)),
    listPublications(d, id),
    d.select({ kind: schema.notificationLog.kind, status: schema.notificationLog.status, at: schema.notificationLog.createdAt }).from(schema.notificationLog).where(and(eq(schema.notificationLog.userId, id), eq(schema.notificationLog.channel, 'email'), gte(schema.notificationLog.createdAt, since30))).orderBy(desc(schema.notificationLog.createdAt)).limit(20),
    d.select().from(schema.accountNote).where(eq(schema.accountNote.userId, id)).orderBy(desc(schema.accountNote.createdAt)),
    d.select().from(schema.adminAudit).where(eq(schema.adminAudit.targetUserId, id)).orderBy(desc(schema.adminAudit.createdAt)).limit(20),
    d.select().from(schema.trialRequest).where(or(eq(schema.trialRequest.userId, id), eq(schema.trialRequest.email, a.email))).orderBy(desc(schema.trialRequest.createdAt)).limit(3),
    d.select({ kind: schema.emailLog.kind, status: schema.emailLog.status, at: schema.emailLog.at }).from(schema.emailLog).where(and(eq(schema.emailLog.userId, id), gte(schema.emailLog.at, since30))).orderBy(desc(schema.emailLog.at)).limit(20),
  ]);
  /** E-mails envoyés sur 30 j : compte (sécurité, abonnement) + atelier (factures, tickets, relances). Type et statut seulement. */
  const sentMails = [
    ...accountMails.map((m) => ({ ...m, source: 'Compte', label: accountEmailLabel(m.kind) })),
    ...workshopMails.map((m) => ({ ...m, source: 'Atelier', label: workshopEmailLabel(m.kind) })),
  ].sort((x, y) => y.at.getTime() - x.at.getTime()).slice(0, 20);
  const mailsFailed = sentMails.filter((m) => m.status === 'failed').length;
  const st = STATE[a.state];
  const origin = requests[0];
  const left = daysUntil(a.trialEnd);
  const firstLogin = a.trialStartedAt ?? null;
  // Parrainage : code du compte, compteurs, et parrain éventuel (docs/9_PROPAGATION.md §5).
  const [[refCode], refStats, [referredBy]] = await Promise.all([
    d.select().from(schema.referralCode).where(eq(schema.referralCode.userId, id)),
    referralStats(d, id),
    d.select({ code: schema.referral.code, referrerId: schema.referral.referrerId, source: schema.referral.source, at: schema.referral.createdAt, reward: schema.referral.reward })
      .from(schema.referral).where(eq(schema.referral.referredId, id)),
  ]);
  const canDelete = !(a.stripeSubscriptionId && (a.status === 'active' || a.status === 'past_due'));

  return (
    <div className="mx-auto max-w-[1280px]">
      <Link href="/ateliers" className="mb-4 inline-flex items-center gap-1.5 font-mono text-[12px] text-muted-foreground hover:text-brand-600"><ArrowLeft className="size-3.5" /> Ateliers</Link>

      {/* En-tête */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Initials name={a.name} className="size-14 text-[17px]" />
          <div className="min-w-0">
            <h1 className="display truncate text-[28px] sm:text-[34px]">{a.workshopName ?? a.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px] text-muted-foreground">
              {a.workshopName && <span>{a.name}</span>}
              <span>{a.email}</span>
              <Badge tone={st.tone} dot>{st.label}</Badge>
              {a.role === 'admin' && <Badge tone="info">admin</Badge>}
              {a.twoFactorEnabled && <Badge tone="success"><ShieldCheck className="size-3" /> 2FA</Badge>}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <EditAccountDialog userId={a.id} name={a.name} email={a.email} />
          <Button asChild variant="outline" size="sm"><a href={`/ateliers/${a.id}/export`}><Download /> Export RGPD</a></Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {/* Essai & abonnement */}
          <Card>
            <CardHeader icon={<CreditCard />} title="Essai et abonnement" description={st.help} action={a.stripeCustomerId ? <a href={`https://dashboard.stripe.com/customers/${a.stripeCustomerId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[12px] text-primary-strong hover:underline">Stripe <ExternalLink className="size-3" /></a> : undefined} />
            <CardBody>
              <KeyValue items={[
                ['Statut', <Badge key="s" tone={st.tone} dot>{st.label}</Badge>],
                ['Essai', a.state === 'invited' || a.state === 'pending' ? `${trialText(a.trialDays)} — démarrera à la 1re connexion` : a.trialEnd ? `${a.trialStartedAt ? `du ${fmtDate(a.trialStartedAt)} ` : ''}au ${fmtDate(a.trialEnd)}${a.state === 'trialing' ? ` (J-${left})` : ''}` : '—'],
                ['Formule', a.plan ? PLAN[a.plan] ?? a.plan : '—'],
                ['Période en cours', a.periodEnd ? `jusqu’au ${fmtDate(a.periodEnd)}${a.cancelAtPeriodEnd ? ' · résiliation programmée' : ''}` : '—'],
                ['Offre', a.offer === 'site' ? 'Site & boutique' : 'App seule'],
                ['Abonnement Stripe', a.stripeSubscriptionId ? <span key="sub" className="font-mono text-[12px]">{a.stripeSubscriptionId}</span> : 'aucun'],
              ]} />
              <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
                {a.offer === 'site'
                  ? <ActionButton action={setOffer.bind(null, a.id, 'app')} icon={<Globe />} label="Retirer l’offre Site" variant="ghost" success="Offre Site retirée" confirm={{ title: 'Retirer l’offre Site ?', description: '« Mon site » disparaît de l’app. Le site publié reste en base, sans être supprimé.' }} />
                  : <ActionButton action={setOffer.bind(null, a.id, 'site')} icon={<Globe />} label="Offrir l’offre Site" success="Offre Site activée" confirm={{ title: 'Activer l’offre Site & boutique ?', description: 'Sans paiement Stripe (atelier pilote, geste commercial). « Mon site » apparaît dans l’app à la prochaine ouverture.' }} />}
                <TrialDialog userId={a.id} pendingDays={a.state === 'invited' || a.state === 'pending' ? a.trialDays : null} currentEnd={a.trialEnd?.toISOString() ?? null} />
                {a.state !== 'active' && a.state !== 'canceling' && <ActionButton action={setEntitlement.bind(null, a.id, 'active')} icon={<Zap />} label="Activer (31 j, manuel)" success="Abonnement activé" confirm={{ title: 'Activer manuellement ?', description: 'Accès complet pendant 31 jours, sans paiement Stripe (ex. geste commercial). Le cron Stripe ne touche pas ce compte s’il n’a pas d’abonnement.' }} />}
                {a.state !== 'suspended'
                  ? <ActionButton action={setEntitlement.bind(null, a.id, 'suspended')} icon={<PauseCircle />} label="Suspendre" variant="ghost" danger confirmLabel="Suspendre" confirm={{ title: `Suspendre ${a.name} ?`, description: 'L’app passe en lecture seule et les sessions sont fermées. Les données de l’atelier restent sur ses appareils, exportables.' }} success="Compte suspendu" />
                  : <ActionButton action={setEntitlement.bind(null, a.id, 'trialing')} icon={<PlayCircle />} label="Réactiver" success="Compte réactivé" />}
              </div>
            </CardBody>
          </Card>

          {/* Appareils & sauvegarde */}
          <Card>
            <CardHeader icon={<HardDrive />} title="Appareils et sauvegarde" description="Dates et état seulement : le contenu reste sur les appareils de l’atelier." />
            {devices.length === 0 ? <CardBody className="text-[13.5px] text-muted-foreground">Aucun appareil n’a encore envoyé de signal.</CardBody> : (
              <ul className="divide-y border-t">
                {devices.map((h) => {
                  const bad = h.state && BAD_BACKUP_STATES.includes(h.state);
                  const last = Math.max(h.lastSyncAt?.getTime() ?? 0, h.lastExportAt?.getTime() ?? 0);
                  return (
                    <li key={h.deviceId} className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13.5px]">
                      <Monitor className="size-4 text-muted-foreground" />
                      <span className="min-w-0 flex-1"><span className="block font-medium">{h.label ?? 'Appareil'}</span><span className="block text-[12px] text-muted-foreground">{SYNC_MODE[h.mode ?? ''] ?? h.mode ?? '—'} · vu {fmtRelative(h.lastSeenAt)}</span></span>
                      <span className="text-[12px] text-muted-foreground">{last ? `sauvegardé ${fmtRelative(new Date(last))}` : 'jamais sauvegardé'}</span>
                      <Badge tone={bad ? 'danger' : h.state === 'idle' ? 'success' : 'neutral'}>{SYNC_STATE[h.state ?? ''] ?? h.state ?? '—'}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Accès */}
          <Card>
            <CardHeader icon={<KeyRound />} title="Accès et sessions" />
            <CardBody>
              <KeyValue items={[
                ['Compte créé', `${fmtDate(a.createdAt)} (${fmtRelative(a.createdAt)})`],
                ['Mot de passe', a.hasPassword ? 'choisi' : 'pas encore (invitation en attente)'],
                ['Première connexion', firstLogin ? fmtDate(firstLogin, 'd MMM yyyy à HH:mm') : a.hasPassword ? 'avant le suivi (ancien compte)' : '—'],
                ['Dernière activité', a.lastSeen ? fmtRelative(a.lastSeen) : 'jamais'],
              ]} />
              {sessions.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t pt-3 text-[12.5px]">
                  {sessions.map((s) => <li key={s.id} className="flex justify-between gap-3"><span>{uaLabel(s.userAgent)}{s.impersonatedBy ? ' · admin' : ''}</span><span className="text-muted-foreground">{fmtRelative(s.updatedAt)}</span></li>)}
                </ul>
              )}
              <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
                {a.state === 'invited'
                  ? <ActionButton action={resendAccountInvite.bind(null, a.id)} icon={<MailPlus />} label="Renvoyer l’invitation" success="Invitation renvoyée" />
                  : <ActionButton action={sendPasswordReset.bind(null, a.id)} icon={<KeyRound />} label="Lien de nouveau mot de passe" success="Lien envoyé" confirm={{ title: 'Envoyer un lien de réinitialisation ?', description: 'Un e-mail part pour choisir un nouveau mot de passe (valable 24 h). Le lien est aussi copié pour vous.' }} confirmLabel="Envoyer" />}
                {sessions.length > 0 && <ActionButton action={signOutUser.bind(null, a.id)} icon={<LogOut />} label="Déconnecter partout" variant="ghost" success="Sessions fermées" confirm={{ title: 'Fermer toutes ses sessions ?', description: 'Il faudra se reconnecter sur chaque appareil.' }} />}
              </div>
            </CardBody>
          </Card>

          {/* E-mails envoyés */}
          <Card>
            <CardHeader icon={<Mail />} title="E-mails envoyés" description={`30 derniers jours · compte (sécurité, abonnement) et atelier (factures, tickets, relances)${mailsFailed ? ` · ${mailsFailed} en échec` : ''}`} />
            {sentMails.length === 0 ? <CardBody className="text-[13.5px] text-muted-foreground">Aucun e-mail envoyé sur 30 jours.</CardBody> : (
              <ul className="divide-y border-t">
                {sentMails.map((m, i) => (
                  <li key={i} className="flex items-center gap-3 px-5 py-2 text-[13px]">
                    <span className="w-14 font-mono text-[11px] uppercase text-muted-foreground">{m.source}</span>
                    <span className="flex-1">{m.label}</span>
                    <Badge tone={m.status === 'failed' ? 'danger' : m.status === 'queued' || m.status === 'sending' ? 'neutral' : 'success'}>{m.status === 'failed' ? 'échec' : m.status === 'queued' || m.status === 'sending' ? 'en file' : 'envoyé'}</Badge>
                    <span className="w-24 text-right text-[12px] text-muted-foreground">{fmtRelative(m.at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          {/* Origine */}
          <Card>
            <CardHeader icon={<UserRound />} title="Profil" />
            <CardBody>
              <KeyValue items={[
                ['Origine', origin ? (origin.source === 'admin' ? 'Ajouté par l’admin' : origin.source?.startsWith('admin:') ? 'Invité par l’admin' : `Demande du site${origin.source ? ` (${origin.source})` : ''}`) : 'Compte direct'],
                ['Atelier', origin?.workshopName ?? '—'],
                ['Type d’atelier', origin ? WORKSHOP[origin.workshopType] ?? origin.workshopType : '—'],
                ['Ville', origin?.city ?? '—'],
              ]} />
              {origin?.message && <p className="mt-3 border-l-2 border-brand-200 bg-brand-50/50 px-3 py-2 text-[13px]">{origin.message}</p>}
            </CardBody>
          </Card>

          {/* Parrainage */}
          <Card>
            <CardHeader icon={<Gift />} title="Parrainage" description="Code personnalisé, ambassadrice" action={<Link href="/parrainage" className="font-mono text-[12px] text-primary-strong hover:underline">Tous les codes</Link>} />
            <CardBody className="space-y-4">
              <KeyValue items={[
                ['Code', refCode ? <span key="c" className="flex flex-wrap items-center gap-2"><span className="font-mono">{refCode.code}</span>{refCode.ambassador && <Badge tone="info">ambassadrice</Badge>}</span> : 'pas encore créé'],
                ['Lien', refCode ? <a key="l" href={referralUrl(WEB_URL, refCode.code, 'admin')} target="_blank" rel="noreferrer" className="font-mono text-[12px] break-all text-primary-strong hover:underline">{referralUrl(WEB_URL, refCode.code, 'admin').replace(/&utm_.*$/, '')}</a> : '—'],
                ['Filleuls', `${refStats.signups} inscrit${refStats.signups > 1 ? 's' : ''} · ${refStats.subscribers} abonné${refStats.subscribers > 1 ? 's' : ''} · ${refStats.monthsEarned} mois gagné${refStats.monthsEarned > 1 ? 's' : ''}`],
                ['Parrainé par', referredBy ? <span key="p"><Link href={`/ateliers/${referredBy.referrerId}`} className="font-mono hover:underline">{referredBy.code}</Link>{referredBy.source ? ` · via ${referredBy.source}` : ''} · {fmtDate(referredBy.at)}{referredBy.reward ? ` · récompense : ${referredBy.reward}` : ''}</span> : '—'],
              ]} />
              <div className="border-t pt-4"><ReferralForm userId={a.id} code={refCode?.code ?? null} ambassador={!!refCode?.ambassador} label={refCode?.label ?? null} /></div>
            </CardBody>
          </Card>

          {/* Publications */}
          <Card>
            <CardHeader icon={<Globe />} title="Publications" description="Vitrine, portails de dépôt, factures envoyées" action={publications.length ? <Link href="/publications" className="font-mono text-[12px] text-primary-strong hover:underline">Toutes</Link> : undefined} />
            {publications.length === 0 ? <CardBody className="text-[13.5px] text-muted-foreground">Aucune publication.</CardBody> : (
              <ul className="divide-y border-t">
                {publications.slice(0, 8).map((p) => {
                  const ps = publicationStatus(p);
                  const url = publicUrl(p);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5 text-[13px]">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{publicationTitle(p)}</span>
                        <span className="block text-[12px] text-muted-foreground">
                          {kindLabel(p.kind)} · {fmtRelative(p.updatedAt)}
                          {url && <> · <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-strong hover:underline">/a/{p.slug} <ExternalLink className="size-3" /></a></>}
                        </span>
                      </span>
                      <Badge tone={PUBLICATION_STATUS[ps].tone} dot>{PUBLICATION_STATUS[ps].label}</Badge>
                      {ps !== 'expired' && <ActionButton action={setPublicationRevoked.bind(null, p.id, ps === 'online')} label={ps === 'online' ? 'Hors ligne' : 'Remettre'} size="sm" variant="ghost" confirm={ps === 'online' ? { title: 'Mettre cette publication hors ligne ?', description: 'Modération : le lien ne fonctionne plus. L’atelier pourra la republier depuis l’app.' } : undefined} success="Publication mise à jour" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Notes */}
          <Card>
            <CardHeader icon={<NotebookPen />} title="Notes internes" description="Visibles uniquement dans l’admin." />
            <CardBody className="space-y-3">
              <NoteForm userId={a.id} />
              {notes.map((n) => (
                <div key={n.id} className="group border-l-2 border-brand-200 pl-3 text-[13px]">
                  <p className="whitespace-pre-wrap">{n.body}</p>
                  <p className="mt-1 flex items-center gap-2 text-[11.5px] text-muted-foreground">{n.adminEmail ?? 'admin'} · {fmtRelative(n.createdAt)}
                    <span className="opacity-0 transition-opacity group-hover:opacity-100"><ActionButton action={deleteNote.bind(null, n.id, a.id)} label="Supprimer la note" icon={<Trash2 />} size="icon-sm" variant="ghost" /></span>
                  </p>
                </div>
              ))}
            </CardBody>
          </Card>

          {/* Journal */}
          <Card>
            <CardHeader icon={<ScrollText />} title="Journal du compte" />
            {audit.length === 0 ? <EmptyState title="Aucune action admin" className="py-6" /> : (
              <ul className="divide-y border-t">
                {audit.map((r) => <li key={r.id} className="flex justify-between gap-3 px-5 py-2 text-[12.5px]"><span>{auditLabel(r.action)}</span><span className="shrink-0 text-muted-foreground">{fmtDate(r.createdAt, 'dd/MM/yy HH:mm')}</span></li>)}
              </ul>
            )}
          </Card>

          {/* Zone sensible */}
          {a.id !== me.id && (
            <Card className="border-danger/25">
              <CardHeader title="Supprimer le compte" description={canDelete ? 'Définitif. Les données de l’atelier restent sur ses appareils.' : 'Abonnement Stripe en cours : résiliez-le d’abord dans Stripe.'} />
              <CardBody>
                <ActionButton action={deleteUser.bind(null, a.id)} icon={<Trash2 />} label="Supprimer définitivement" variant="outline" danger confirmLabel="Supprimer" className="text-danger" confirm={{ title: `Supprimer le compte de ${a.name} ?`, description: 'Compte, abonnement, publications et appareils sont supprimés du serveur. Irréversible. Pensez à l’export RGPD s’il a été demandé.' }} success="Compte supprimé" />
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
