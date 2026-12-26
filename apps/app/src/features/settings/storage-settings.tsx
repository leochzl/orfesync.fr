'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Cloud, Download, HardDrive, Loader2, RefreshCw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { readBackup } from '@orfesync/sync';
import { useSync, MODE_LABEL, remoteStatus, type SyncMode } from '@/lib/sync/client';
import { connectHref, isRemote, PROVIDER_LABEL, REMOTE_PROVIDERS, type RemoteProvider, type RemoteStatus } from '@/lib/sync/remote';
import { forgetDriveAccess } from '@/lib/sync/drive';
import { forgetOnedriveAccess } from '@/lib/sync/onedrive';
import { forgetNextcloud } from '@/lib/sync/nextcloud';
import { exportEverything } from '@/lib/backup/export';
import { db, useData } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { saveWorkshop } from '@/lib/domain/workshop';
import { downloadPhotoZip, resetPhotoFolder, syncPhotoFolder, usePhotoFolder } from '@/lib/sync/photo-folder';
import { Checkbox } from '@/components/ui/input';
import { goConnect } from '@/components/connecting-overlay';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, fmtRelative } from '@/lib/utils';
import { NextcloudConnect } from './nextcloud-connect';
import { DemoStorageNotice, useDemo } from '@/features/demo/demo';
import { confirmDialog } from '@/components/ui/confirm';

export const MODES: { mode: SyncMode; title: string; text: string }[] = [
  { mode: 'drive', title: 'Google Drive (recommandé)', text: 'Tout l’atelier, photos comprises, dans un dossier « OrfèSync » de votre propre Google Drive. Vos appareils se synchronisent par ce dossier ; l’app ne voit rien d’autre de votre Drive.' },
  { mode: 'onedrive', title: 'OneDrive', text: 'Même principe dans votre OneDrive (dossier « Applications › OrfèSync »).' },
  { mode: 'nextcloud', title: 'Nextcloud', text: 'Même principe dans votre Nextcloud (hébergeur de votre choix).' },
  { mode: 'cloud', title: 'Cloud OrfèSync', text: 'Sauvegardé chez nous, en France ou dans l’Union européenne, et partagé entre vos appareils. Rien à connecter.' },
  { mode: 'local', title: 'Sur cet appareil seulement', text: 'Rien ne sort de l’appareil. Pensez à exporter une sauvegarde régulièrement.' },
];

/** Où vivent les données (docs/2_ARCHITECTURE.md §5) : choix de la cible, état, sauvegarde manuelle et restauration. */
export function StorageSettings() {
  return useDemo() ? <DemoStorageNotice /> : <RealStorageSettings />;
}

function RealStorageSettings() {
  const sync = useSync();
  const [remote, setRemote] = useState<Partial<Record<RemoteProvider, RemoteStatus>>>({});
  const [ncOpen, setNcOpen] = useState(false);
  const params = useSearchParams();
  // Retour de la connexion Google / Microsoft : on bascule la synchro sur le service tout juste connecté.
  useEffect(() => {
    for (const p of ['drive', 'onedrive'] as const) {
      const r = params.get(p);
      if (!r) continue;
      if (r === 'ok') void sync.setMode(p).then(() => toast.success(`${PROVIDER_LABEL[p]} connecté : vos données s’y synchronisent.`));
      else toast.error(r === 'refuse' ? 'Connexion annulée.' : r === 'non-configure' ? `${PROVIDER_LABEL[p]} n’est pas disponible sur ce serveur.` : `Connexion à ${PROVIDER_LABEL[p]} impossible, réessayez.`);
      window.history.replaceState(null, '', '/reglages?onglet=stockage');
    }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void sync.init();
    for (const p of REMOTE_PROVIDERS) void remoteStatus(p).then((s) => setRemote((r) => ({ ...r, [p]: s }))).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (m: SyncMode) => {
    if (isRemote(m) && !remote[m]?.connected) {
      if (m === 'nextcloud') return setNcOpen(true);
      const href = connectHref(m);
      if (href) return goConnect(href, PROVIDER_LABEL[m]);
    }
    await sync.setMode(m);
    toast.success(`Données : ${MODE_LABEL[m]}`);
  };

  const disconnect = async (p: RemoteProvider) => {
    if (!(await confirmDialog({ title: `Déconnecter ${PROVIDER_LABEL[p]} ?`, description: `Les fichiers déjà enregistrés y restent. Si c’est la synchro active, vos données ne seront plus que sur cet appareil.`, confirmLabel: 'Déconnecter' }))) return;
    if (p === 'drive') await forgetDriveAccess();
    else if (p === 'onedrive') await forgetOnedriveAccess();
    else await forgetNextcloud();
    setRemote((r) => ({ ...r, [p]: { configured: true, connected: false, email: null } }));
    if (sync.mode === p) await sync.setMode('local');
  };

  const restore = async (file: File) => {
    const { store, accountId } = useData.getState();
    if (!store || !accountId) return;
    try {
      const { snapshot: snap } = await readBackup(new Uint8Array(await file.arrayBuffer()), accountId);
      if (!(await confirmDialog({ title: 'Fusionner cette sauvegarde ?', description: 'Elle est mélangée aux données de cet appareil : pour chaque élément, la version la plus récente l’emporte. Rien n’est supprimé.', confirmLabel: 'Fusionner', danger: true }))) return;
      const r = await store.mergeSnapshot(snap as Parameters<typeof store.mergeSnapshot>[0]);
      toast.success(`Sauvegarde fusionnée : ${r.changed} élément${r.changed > 1 ? 's' : ''} mis à jour.`);
    } catch (e) {
      toast.error((e as Error).message || 'Fichier illisible.');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Où vivent vos données" icon={<Cloud />} description="OrfèSync travaille toujours sur une copie locale (l’app marche hors connexion) puis synchronise avec l’endroit choisi." />
        <CardBody className="space-y-2">
          {MODES.map((m) => {
            const active = sync.mode === m.mode;
            const r = isRemote(m.mode) ? remote[m.mode] : undefined;
            return (
              <div key={m.mode} className={cn('flex flex-wrap items-start gap-3 border p-3', active && 'border-lav-600 bg-lav-50')}>
                <div className="min-w-[min(100%,14rem)] flex-1">
                  <p className="font-medium">{m.title}{r?.email ? <span className="ml-2 text-[12.5px] font-normal text-muted-foreground">{r.email}</span> : null}</p>
                  <p className="text-[13px] text-muted-foreground">{m.text}</p>
                  {r && !r.configured && <p className="mt-1 text-[12.5px] text-muted-foreground">Non disponible sur ce serveur pour l’instant.</p>}
                </div>
                <div className="flex gap-2">
                  {isRemote(m.mode) && r?.connected && <Button size="sm" variant="ghost" onClick={() => disconnect(m.mode as RemoteProvider)}>Déconnecter</Button>}
                  {active ? <span className="px-2 py-1 text-[12.5px] font-medium text-lav-800">Actif</span> : <Button size="sm" variant="outline" disabled={!!r && !r.configured} onClick={() => choose(m.mode)}>Choisir</Button>}
                </div>
              </div>
            );
          })}
          {ncOpen && <NextcloudConnect onConnected={async () => { setNcOpen(false); await sync.setMode("nextcloud"); }} />}
          <PhotoFolderOption mode={sync.mode} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="État de la synchro" icon={<RefreshCw />} />
        <CardBody className="space-y-3 text-[14px]">
          <p>
            {sync.mode === 'local' ? 'Synchro désactivée (données sur cet appareil).' : sync.state === 'syncing' ? 'Synchro en cours…' : sync.lastSyncAt ? `Dernière synchro ${fmtRelative(sync.lastSyncAt)}.` : 'Pas encore synchronisé.'}
            {sync.error && <span className="block text-[13px] text-danger">{sync.error}</span>}
          </p>
          {sync.mode !== 'local' && (
            <Button size="sm" variant="outline" disabled={sync.state === 'syncing'} onClick={() => sync.syncNow()}>
              {sync.state === 'syncing' ? <Loader2 className="animate-spin" /> : <RefreshCw />} Synchroniser maintenant
            </Button>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Sauvegarde manuelle" icon={<HardDrive />} description="Un fichier .orfe contenant tout l’atelier : à ranger sur une clé USB ou un disque. Il ne s’ouvre qu’avec votre compte." />
        <CardBody className="flex flex-wrap gap-2">
          <Button size="sm" onClick={async () => { try { await exportEverything(); sync.markExported(); toast.success('Sauvegarde enregistrée.'); } catch (e) { toast.error((e as Error).message); } }}>
            <Download /> Télécharger une sauvegarde
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-2 border px-3 py-1.5 text-[13px] hover:bg-muted">
            <Upload className="size-4" /> Restaurer un fichier .orfe
            <input type="file" accept=".orfe" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = ''; }} />
          </label>
          {sync.lastExportAt && <p className="w-full text-[12.5px] text-muted-foreground">Dernier export {fmtRelative(sync.lastExportAt)}.</p>}
        </CardBody>
      </Card>
    </div>
  );
}

const PHOTO_PLACE: Record<RemoteProvider, string> = { drive: 'Google Drive › OrfèSync › Photos', onedrive: 'OneDrive › Applications › OrfèSync › Photos', nextcloud: 'Nextcloud › OrfèSync › Photos' };

/** Option « dossier Photos lisible » (docs/2_ARCHITECTURE.md §5.3) : réglage de l'atelier, actif avec un stockage en ligne. */
function PhotoFolderOption({ mode }: { mode: SyncMode }) {
  const w = useWorkshop();
  const pf = usePhotoFolder();
  const provider = isRemote(mode) ? mode : null;
  const on = !!w.photoFolder;
  const run = () => provider && void syncPhotoFolder(db(), provider, true);
  const toggle = async (v: boolean) => {
    await saveWorkshop(db(), { photoFolder: v });
    await resetPhotoFolder();
    if (v && provider) {
      toast.success(`Les photos partent dans ${PHOTO_PLACE[provider]}.`);
      run();
    } else if (!v) toast.success('Option retirée : les photos déjà envoyées restent dans le dossier, elles ne sont plus mises à jour.');
  };
  return (
    <div className="mt-3 space-y-1.5 border-t border-dashed pt-3">
      <Checkbox
        checked={on}
        disabled={!provider && !on}
        onChange={(e) => void toggle(e.target.checked)}
        label={<span className="font-medium">Ranger aussi mes photos dans un dossier « Photos » {provider ? `de ${PROVIDER_LABEL[provider]}` : 'de mon Drive'}</span>}
      />
      <p className="pl-6 text-[13px] text-muted-foreground">
        Un sous-dossier par modèle, avec ses photos (« bague-lune-1.jpg ») et celles de ses pièces (« LUN-26A-0002-1.jpg »). Pratique pour la boutique en ligne, les réseaux ou la presse.
        Seules les photos de modèles et de pièces y vont : jamais les pièces d’identité, signatures ni photos d’achats. Ces photos sont visibles par toute personne qui a accès à ce dossier.
      </p>
      {!provider && <p className="pl-6 text-[12.5px] text-muted-foreground">La case est disponible avec Google Drive, OneDrive ou Nextcloud. Ici, téléchargez le même rangement en un fichier .zip, à garder sur une clé USB ou dans le dossier de votre choix.</p>}
      <div className="pl-6">
        <Button size="sm" variant={provider ? 'ghost' : 'outline'} onClick={() => {
          const n = downloadPhotoZip(db());
          if (n) toast.success(`${n} photo${n > 1 ? 's' : ''} rangée${n > 1 ? 's' : ''} par modèle, dans le fichier téléchargé.`);
          else toast.info('Aucune photo de modèle ou de pièce pour l’instant.');
        }}>
          <Download /> Télécharger mes photos rangées (.zip)
        </Button>
      </div>
      {provider && on && (
        <div className="flex flex-wrap items-center gap-2 pl-6 text-[12.5px]">
          <span className={cn(pf.state === 'error' ? 'text-danger' : 'text-muted-foreground')}>
            {pf.state === 'working' ? `Envoi des photos… ${pf.done} / ${pf.total}` : pf.state === 'error' ? pf.error : pf.at ? `Dossier à jour : ${pf.count ?? 0} photo${(pf.count ?? 0) > 1 ? 's' : ''}, ${PHOTO_PLACE[provider]}.` : `Mis à jour après chaque synchro, dans ${PHOTO_PLACE[provider]}.`}
          </span>
          {pf.state !== 'working' && <Button size="sm" variant="ghost" onClick={run}><RefreshCw /> Mettre à jour maintenant</Button>}
        </div>
      )}
    </div>
  );
}
