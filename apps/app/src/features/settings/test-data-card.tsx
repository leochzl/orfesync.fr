'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FlaskConical, Loader2, LogOut, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { LocalStore } from '@orfesync/db-local';
import { useData, lastAccountId } from '@/lib/data';
import { setDemo } from '@/lib/demo/mode';
import { backendFor, useSync, MODE_LABEL } from '@/lib/sync/client';
import { enterDemo, exitDemo, resetDemo, useDemo } from '@/features/demo/demo';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/components/ui/confirm';

/** Données de test : atelier d'exemple (base séparée) et remise à zéro complète. */
export function TestDataCard() {
  const demo = useDemo();
  const router = useRouter();
  const mode = useSync((s) => s.mode);
  const [busy, setBusy] = useState(false);
  const [withRemote, setWithRemote] = useState(true);
  const remote = mode !== 'local';

  /** Efface tout : base de l'atelier, base d'exemple, et (option) les fichiers de synchro du compte. */
  const wipeAll = async () => {
    setBusy(true);
    const errors: string[] = [];
    try {
      if (!demo && remote && withRemote) {
        const backend = backendFor(mode);
        try {
          for (const f of (await backend?.list()) ?? []) await backend!.remove(f.name);
        } catch (e) {
          errors.push(`${MODE_LABEL[mode]} : ${(e as Error).message}`);
        }
      }
      const { accountId, deviceId } = useData.getState();
      const base = accountId?.replace(/^demo_/, '') ?? lastAccountId();
      await useData.getState().wipe();
      if (base) {
        for (const name of [`orfesync_${base}`, `orfesync_demo_${base}`]) {
          try { await (await LocalStore.open(name, deviceId)).destroy(); } catch { /* déjà effacée */ }
        }
      }
      setDemo(false);
      if (errors.length) toast.warning('Appareil effacé, mais la sauvegarde distante n’a pas pu être vidée.', { description: errors.join(' · ') });
      else toast.success('Tout est effacé : vous repartez de zéro.');
      window.location.assign('/bienvenue');
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Données de test" icon={<FlaskConical />} description="Un atelier fictif déjà rempli (matières, modèles, pièces, dépôt, salons, clientes, factures, livre de police) pour essayer toutes les fonctions. Il vit dans un espace séparé : vos vraies données ne sont ni modifiées ni mélangées, et rien n’est synchronisé ni envoyé." />
        <CardBody className="flex flex-wrap gap-2">
          {demo ? (
            <>
              <Button onClick={exitDemo}><LogOut /> Quitter les données de test</Button>
              <Button variant="outline" onClick={async () => { if (await confirmDialog({ title: 'Recharger un atelier d’exemple neuf ?', description: 'Ce que vous avez saisi dans les données de test sera effacé. Vos vraies données ne sont pas touchées.', confirmLabel: 'Recharger', danger: true })) void resetDemo(); }}><RotateCcw /> Recharger les données de test</Button>
            </>
          ) : (
            <Button onClick={enterDemo}><FlaskConical /> Charger les données de test</Button>
          )}
        </CardBody>
      </Card>

      <Card className="border-danger/30">
        <CardHeader title="Tout supprimer" icon={<Trash2 />} description={demo ? 'Efface les données de test et celles de votre atelier sur cet appareil, puis relance la configuration guidée.' : 'Efface toutes les données de l’atelier sur cet appareil (et les données de test), puis relance la configuration guidée. Votre compte et votre abonnement ne sont pas touchés.'} />
        <CardBody className="space-y-3 text-[14px]">
          {!demo && remote && (
            <label className="flex items-start gap-2 text-[13.5px]">
              <input type="checkbox" className="mt-1" checked={withRemote} onChange={(e) => setWithRemote(e.target.checked)} />
              <span>Vider aussi la sauvegarde {MODE_LABEL[mode]}. <span className="text-muted-foreground">Sinon, la synchro ramènera les données au prochain démarrage.</span></span>
            </label>
          )}
          <p className="text-[13px] text-muted-foreground">Irréversible. Pensez à « Tout exporter » (Réglages › Import & export) avant si vous voulez garder une copie.</p>
          <Button variant="outline" className="text-danger" disabled={busy} onClick={async () => {
            const ok = await confirmDialog({
              title: 'Tout supprimer ?',
              description: `Toutes les données de l’atelier et les données de test sont effacées de cet appareil${!demo && remote && withRemote ? `, ainsi que la sauvegarde ${MODE_LABEL[mode]}` : ''}. Irréversible.`,
              confirmLabel: 'Tout supprimer',
              danger: true,
              typed: 'EFFACER',
            });
            if (ok) void wipeAll();
          }}>{busy ? <Loader2 className="animate-spin" /> : <Trash2 />} Tout supprimer</Button>
        </CardBody>
      </Card>
    </div>
  );
}
