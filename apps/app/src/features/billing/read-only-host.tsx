'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, FolderDown, Loader2, Minus } from 'lucide-react';
import { toast } from 'sonner';
import { useAccount, isReadOnly } from '@/lib/account';
import { isReadOnlyError, notifyReadOnly } from '@/lib/read-only';
import { exportEverything } from '@/lib/backup/export';
import { Dialog, DialogContent } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { today as localToday } from '@/lib/utils';

const SEEN = 'ofs-readonly-seen';
const today = () => localToday();

/**
 * Lecture seule (essai ou abonnement terminé, docs/19_ABONNEMENT.md §1) :
 * - une fenêtre explicative, au plus une fois par jour : ce qui reste possible, s'abonner, tout exporter ;
 * - toute écriture refusée, même hors bouton (glisser-déposer, saisie en ligne…), affiche un message clair au lieu d'un échec muet.
 */
export function ReadOnlyHost() {
  const router = useRouter();
  const e = useAccount((s) => s.entitlement);
  const ro = isReadOnly(e);
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const onReject = (ev: PromiseRejectionEvent) => {
      if (!isReadOnlyError(ev.reason)) return;
      ev.preventDefault();
      notifyReadOnly();
    };
    window.addEventListener('unhandledrejection', onReject);
    return () => window.removeEventListener('unhandledrejection', onReject);
  }, []);

  useEffect(() => {
    if (!ro) return;
    let seen: string | null = null;
    try { seen = localStorage.getItem(SEEN); } catch { /* stockage indisponible : on montre la fenêtre */ }
    if (seen !== today()) setOpen(true);
  }, [ro]);

  const close = () => {
    try { localStorage.setItem(SEEN, today()); } catch { /* sans gravité */ }
    setOpen(false);
  };
  if (!ro || !e) return null;
  const suspended = e.status === 'suspended';
  const title = suspended ? 'Votre compte est suspendu' : e.hasSubscription ? 'Votre abonnement est terminé' : 'Votre essai gratuit est terminé';
  const can = ['Consulter tout votre atelier : stock, pièces, dépôts, factures, registres, compta', 'Tout exporter en un clic (fichier de sauvegarde .orfe)', 'Garder vos données : rien n’est supprimé, tout reste sur votre appareil'];
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent title={title} description={suspended ? 'OrfèSync est en lecture seule. Répondez à l’un de nos e-mails pour en savoir plus.' : 'OrfèSync passe en lecture seule. Abonnez-vous pour reprendre exactement où vous en étiez.'}>
        <ul className="space-y-2 text-[14px]">
          {can.map((x) => <li key={x} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-success" />{x}</li>)}
          <li className="flex gap-2.5 text-muted-foreground"><Minus className="mt-0.5 size-4 shrink-0" />Ajouter ou modifier quoi que ce soit</li>
        </ul>
        {!suspended && <p className="mt-4 border-l-2 border-lav-600 bg-lav-50 px-3 py-2 text-[13px]">Mensuel 9 €/mois ou annuel 90 €/an (2 mois offerts), sans engagement.</p>}
        <div data-slot="dialog-footer" className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={close}>Continuer en lecture seule</Button>
          <Button
            variant="outline"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              try { await exportEverything(); toast.success('Export complet enregistré.'); } catch (err) { toast.error((err as Error).message); }
              setExporting(false);
            }}
          >
            {exporting ? <Loader2 className="animate-spin" /> : <FolderDown />} Tout exporter
          </Button>
          {!suspended && <Button onClick={() => { close(); router.push('/reglages?onglet=abonnement'); }}>Choisir ma formule</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
