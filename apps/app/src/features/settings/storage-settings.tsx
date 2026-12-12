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
import { useData } from '@/lib/data';
import { goConnect } from '@/components/connecting-overlay';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, fmtRelative } from '@/lib/utils';
import { NextcloudConnect } from './nextcloud-connect';
import { DemoStorageNotice, useDemo } from '@/features/demo/demo';
import { confirmDialog } from '@/components/ui/confirm';

export const MODES: { mode: SyncMode; title: string; text: string }[] = [
  { mode: 'cloud', title: 'Cloud OrfèSync (recommandé)', text: 'Tout est sauvegardé chez nous, en France ou dans l’Union européenne, et partagé entre vos appareils. Rien à configurer.' },
  { mode: 'drive', title: 'Google Drive', text: 'Un dossier « OrfèSync » dans votre Google Drive. Vos appareils se synchronisent par ce dossier.' },
  { mode: 'onedrive', title: 'OneDrive', text: 'Un dossier « OrfèSync » dans votre OneDrive.' },
  { mode: 'nextcloud', title: 'Nextcloud', text: 'Un dossier dans votre Nextcloud (hébergeur de votre choix).' },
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
                <div className="min-w-0 flex-1">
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
