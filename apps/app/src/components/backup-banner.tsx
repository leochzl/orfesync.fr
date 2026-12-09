'use client';
import Link from 'next/link';
import { AlertTriangle, GitMerge, X } from 'lucide-react';
import { syncAlert } from '@orfesync/sync';
import { useSync, MODE_LABEL } from '@/lib/sync/client';
import { connectHref, isRemote, PROVIDER_LABEL } from '@/lib/sync/remote';
import { useAccount, trialDaysLeft } from '@/lib/account';
import { goConnect } from './connecting-overlay';
import { Button } from './ui/button';

/**
 * Rappel non bloquant, seul signal de sauvegarde de l'interface (pas d'indicateur permanent, docs/4_UI_UX.md §1) :
 * n'apparaît qu'une fois la configuration lue (`ready`) et s'il y a un vrai problème.
 */
export function BackupBanner() {
  const { ready, mode, state, lastSyncAt, lastExportAt, error } = useSync();
  const ent = useAccount((s) => s.entitlement);
  const days = trialDaysLeft(ent);
  const staleMsg = mode !== 'local' ? syncAlert(lastSyncAt, new Date(), navigator.onLine, MODE_LABEL[mode]) : null;
  let msg: string | null = null;
  let action: React.ReactNode = null;
  if (ent && (ent.status === 'read_only' || ent.status === 'suspended')) {
    msg = ent.status === 'suspended' ? 'Votre compte est suspendu : OrfèSync est en lecture seule. Vos données restent consultables et exportables.' : `${ent.hasSubscription ? 'Votre abonnement est terminé' : 'Votre essai gratuit est terminé'} : OrfèSync est en lecture seule. Vos données restent consultables et exportables.`;
    action = <><Button asChild size="sm" variant="outline"><Link href="/reglages?onglet=donnees">Exporter mes données</Link></Button><Button asChild size="sm"><Link href="/reglages?onglet=abonnement">M’abonner</Link></Button></>;
  } else if (ent?.status === 'past_due') {
    msg = 'Le dernier paiement a échoué. Mettez à jour votre carte pour garder l’accès complet.';
    action = <Button asChild size="sm"><Link href="/reglages?onglet=abonnement">Mettre à jour</Link></Button>;
  } else if (days !== null && days <= 7) {
    msg = `Plus que ${days} jour${days > 1 ? 's' : ''} d’essai gratuit.`;
    action = <Button asChild size="sm"><Link href="/reglages?onglet=abonnement">Choisir une formule</Link></Button>;
  } else if (!ready) {
    // configuration pas encore lue : rien plutôt qu'une fausse alerte
  } else if (state === 'foreign') {
    msg = `${MODE_LABEL[mode]} contient les données d’un autre compte : la synchro est en pause, rien n’a été modifié.`;
    action = <Button asChild size="sm"><Link href="/reglages?onglet=stockage">Voir</Link></Button>;
  } else if (isRemote(mode) && state === 'needs-remote') {
    msg = error ?? `${PROVIDER_LABEL[mode]} n’est plus connecté : vos dernières modifications ne sont que sur cet appareil.`;
    const href = connectHref(mode);
    action = href ? <Button size="sm" onClick={() => goConnect(href, PROVIDER_LABEL[mode])}>Reconnecter</Button> : <Button asChild size="sm"><Link href="/reglages?onglet=stockage">Reconnecter</Link></Button>;
  } else if (state === 'error') {
    msg = 'La dernière synchro n’a pas abouti. Vos données sont bien enregistrées sur cet appareil ; OrfèSync réessaie toutes les 2 minutes.';
    action = <Button asChild size="sm" variant="outline"><Link href="/reglages?onglet=stockage">Voir le détail</Link></Button>;
  } else if (staleMsg) {
    msg = staleMsg;
    action = <Button asChild size="sm" variant="outline"><Link href="/reglages?onglet=stockage">Voir</Link></Button>;
  } else if (mode === 'local' && (!lastExportAt || Date.now() - new Date(lastExportAt).getTime() > 7 * 864e5)) {
    msg = lastExportAt ? 'Votre dernière sauvegarde date de plus d’une semaine.' : 'Vos données ne sont que sur cet appareil : pensez à les sauvegarder.';
    action = <Button asChild size="sm"><Link href="/reglages?onglet=stockage">Sauvegarder</Link></Button>;
  }
  return (
    <>
      {msg && (
        <div className="no-print mb-5 flex flex-wrap items-center gap-3 border border-warning/40 bg-warning-soft px-4 py-3 text-[13.5px]">
          <AlertTriangle className="size-4 shrink-0 text-warning" />
          <span className="flex-1">{msg}</span>
          {action}
        </div>
      )}
      <ConflictsBanner />
    </>
  );
}

/** Modifications faites sur deux appareils à vérifier (messages du moteur de synchro). */
function ConflictsBanner() {
  const messages = useSync((s) => s.conflicts);
  const clear = useSync((s) => s.clearConflicts);
  if (!messages.length) return null;
  const shown = messages.slice(0, 3);
  return (
    <div className="no-print mb-5 border border-warning/40 bg-warning-soft px-4 py-3 text-[13.5px]">
      <div className="flex items-start gap-3">
        <GitMerge className="mt-0.5 size-4 shrink-0 text-warning" />
        <ul className="min-w-0 flex-1 space-y-1">
          {shown.map((m) => <li key={m}>{m}</li>)}
          {messages.length > shown.length && <li className="text-[12.5px] text-muted-foreground">Et {messages.length - shown.length} autre{messages.length - shown.length > 1 ? 's' : ''}.</li>}
        </ul>
        <button type="button" aria-label="Fermer" title="J’ai vérifié" onClick={clear} className="grid size-8 shrink-0 place-items-center text-muted-foreground hover:bg-black/5 hover:text-foreground pointer-coarse:size-11"><X className="size-4" /></button>
      </div>
    </div>
  );
}
