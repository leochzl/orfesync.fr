'use client';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Check, CreditCard, Loader2, PanelsTopLeft, Sparkles } from 'lucide-react';
import { useAccount, trialDaysLeft } from '@/lib/account';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, fmtDate } from '@/lib/utils';

const STATUS = { trialing: ['Essai gratuit', 'primary'], active: ['Abonnement actif', 'success'], past_due: ['Paiement en échec', 'warning'], read_only: ['Lecture seule', 'danger'], suspended: ['Suspendu', 'danger'] } as const;

export function SubscriptionSettings() {
  const { entitlement: e, check } = useAccount();
  const params = useSearchParams();
  const paid = params.get('paiement') === 'ok';
  const fromPortal = params.get('retour') === 'portail';
  const [busy, setBusy] = useState<string | null>(null);
  const [activating, setActivating] = useState(paid);
  // Resynchronise depuis Stripe (filet de sécurité si le webhook tarde), puis relit l'accès.
  const sync = useCallback(async () => {
    await fetch('/api/billing/sync', { method: 'POST', credentials: 'include' }).catch(() => {});
    await check();
  }, [check]);
  useEffect(() => {
    if (paid) return;
    void sync();
  }, [paid, fromPortal, sync]);
  useEffect(() => {
    if (!paid) return;
    toast.success('Merci ! Votre abonnement est en cours d’activation.');
    let n = 0;
    const tick = async () => {
      await sync();
      const s = useAccount.getState().entitlement;
      if ((s?.hasSubscription && s.status === 'active') || ++n >= 15) {
        clearInterval(t);
        setActivating(false);
        if (s?.status === 'active') toast.success('Abonnement activé. Un e-mail de confirmation vous a été envoyé.');
        window.history.replaceState(null, '', '/reglages?onglet=abonnement');
      }
    };
    const t = setInterval(() => void tick(), 2500);
    void tick();
    return () => clearInterval(t);
  }, [paid, sync]);
  if (!e) return <Card className="p-6 text-sm text-muted-foreground">Connectez-vous pour gérer votre abonnement.</Card>;
  const go = async (path: string, body?: unknown) => {
    setBusy(path);
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
      const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
      if (j.url) { location.href = j.url; return; }
      toast.error(j.error ?? 'Une erreur est survenue. Réessayez dans un instant.');
    } catch {
      toast.error('Pas de connexion internet : réessayez une fois en ligne.');
    }
    setBusy(null);
  };
  const trial = trialDaysLeft(e);
  const trialKept = new Date(e.trialEndsAt).getTime() - Date.now() > 49 * 3600_000;
  // Abonnement souscrit pendant l'essai : la période en cours se termine à la fin de l'essai.
  const inTrial = !!e.currentPeriodEnd && new Date(e.trialEndsAt).getTime() > Date.now() && Math.abs(new Date(e.currentPeriodEnd).getTime() - new Date(e.trialEndsAt).getTime()) < 2 * 864e5;
  const [label, tone] = STATUS[e.status];
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Mon abonnement" icon={<CreditCard />} action={<Badge tone={tone}>{label}</Badge>} />
        <CardBody className="space-y-2 text-[14px]">
          {activating && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Activation de votre abonnement…</p>}
          {e.status === 'trialing' && <p>Votre essai gratuit se termine le <b>{fmtDate(e.trialEndsAt)}</b> ({trial} jour{trial === 1 ? '' : 's'}).{!e.hasSubscription && trialKept && ' Abonnez-vous dès maintenant : vous gardez vos jours d’essai, le premier prélèvement n’a lieu qu’à la fin de l’essai.'}</p>}
          {e.status === 'active' && (
            <p>
              Formule <b>{e.offer === 'site' ? (e.plan === 'yearly' ? 'Site & boutique, annuelle (190 €/an)' : 'Site & boutique, mensuelle (19 €/mois)') : e.plan === 'yearly' ? 'annuelle (90 €/an)' : 'mensuelle (9 €/mois)'}</b>
              {e.currentPeriodEnd && (e.cancelAtPeriodEnd
                ? <> — résiliée : accès complet jusqu’au <b>{fmtDate(e.currentPeriodEnd)}</b>, plus aucun prélèvement. Vous pouvez la réactiver ci-dessous.</>
                : inTrial
                  ? <> — essai gratuit en cours : premier prélèvement le <b>{fmtDate(e.currentPeriodEnd)}</b>.</>
                  : <> — prochain renouvellement le <b>{fmtDate(e.currentPeriodEnd)}</b>.</>)}
            </p>
          )}
          {e.status === 'past_due' && <p>Le dernier paiement a échoué. Mettez à jour votre carte : sans régularisation sous 14 jours, OrfèSync passe en lecture seule.</p>}
          {e.status === 'read_only' && <p>{e.hasSubscription ? 'Votre abonnement est terminé' : 'Votre essai gratuit est terminé'} : OrfèSync est en <b>lecture seule</b>. Vos données restent consultables et exportables. Abonnez-vous pour reprendre la saisie, exactement où vous en étiez.</p>}
          {e.status === 'suspended' && <p>Votre compte est <b>suspendu</b> : OrfèSync est en lecture seule. Répondez à l’un de nos e-mails pour en savoir plus.</p>}
          {e.hasSubscription && <Button variant="outline" className="mt-2 h-auto min-h-9 whitespace-normal py-2 text-left pointer-coarse:h-auto pointer-coarse:min-h-11" disabled={!!busy} onClick={() => go('/api/billing/portal')}>{busy === '/api/billing/portal' && <Loader2 className="animate-spin" />} {e.cancelAtPeriodEnd && e.status === 'active' ? 'Réactiver ou gérer mon abonnement' : 'Gérer mon abonnement, ma carte et mes factures'}</Button>}
        </CardBody>
      </Card>
      {!(e.hasSubscription && (e.status === 'active' || e.status === 'past_due')) && e.status !== 'suspended' && (
        <div className="grid gap-4 md:grid-cols-2">
          {([['monthly', 'Mensuel', '9 €', '/ mois', 'Sans engagement'], ['yearly', 'Annuel', '90 €', '/ an', '2 mois offerts — 7,50 €/mois']] as const).map(([plan, name, price, unit, note]) => (
            <Card key={plan} className={cn('p-5 sm:p-6', plan === 'yearly' && 'border-primary/40 ring-1 ring-primary/20')}>
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{name}</p>{plan === 'yearly' && <Badge tone="primary"><Sparkles className="size-3" /> Le plus avantageux</Badge>}</div>
              <p className="mt-4 text-[34px] font-medium tracking-tight">{price}<span className="text-base text-muted-foreground"> {unit}</span></p>
              <p className="text-[13px] text-muted-foreground">{note} · TVA incluse</p>
              {e.status === 'trialing' && trialKept && <p className="mt-1 text-[12.5px] text-success">Aucun prélèvement avant le {fmtDate(e.trialEndsAt)}</p>}
              <ul className="my-5 space-y-1.5 text-[13.5px]">{['Tous les modules inclus', 'Tous vos appareils synchronisés', 'Paramètres légaux et barèmes mis à jour'].map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 text-success" />{x}</li>)}</ul>
              <Button className="w-full" variant={plan === 'yearly' ? 'default' : 'outline'} disabled={!!busy} onClick={() => go('/api/billing/checkout', { plan })}>{busy === '/api/billing/checkout' && <Loader2 className="animate-spin" />} Choisir cette formule</Button>
            </Card>
          ))}
        </div>
      )}
      {e.offer !== 'site' && e.status !== 'suspended' && (
        // Offre Site & boutique (docs/17_SITE_BOUTIQUE.md §4) : une seule ligne, rien d'autre sans l'offre.
        <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
          <div className="grid size-9 shrink-0 place-items-center border border-lav-200 bg-lav-50 text-lav-600"><PanelsTopLeft className="size-4.5" /></div>
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-[14.5px] font-medium">Site & boutique OrfèSync — 19 €/mois</p>
            <p className="text-[13px] text-muted-foreground">Votre site relié à l’atelier : catalogue, stock et commandes à jour tout seuls. Ou 190 €/an.</p>
          </div>
          {e.hasSubscription && (e.status === 'active' || e.status === 'past_due') ? (
            <Button variant="outline" disabled={!!busy} onClick={() => go('/api/billing/portal')}>{busy === '/api/billing/portal' && <Loader2 className="animate-spin" />} Changer de formule</Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={!!busy} onClick={() => go('/api/billing/checkout', { plan: 'monthly', offer: 'site' })}>{busy === '/api/billing/checkout' && <Loader2 className="animate-spin" />} 19 €/mois</Button>
              <Button variant="outline" disabled={!!busy} onClick={() => go('/api/billing/checkout', { plan: 'yearly', offer: 'site' })}>190 €/an</Button>
            </div>
          )}
        </Card>
      )}
      <p className="text-xs text-muted-foreground">Paiement sécurisé par Stripe. Changement de formule et résiliation à tout moment, en un clic, depuis « Gérer mon abonnement ». Un reçu vous est envoyé par e-mail à chaque paiement. Vos données d’atelier restent les vôtres : exportables à tout moment, même sans abonnement.</p>
    </div>
  );
}
