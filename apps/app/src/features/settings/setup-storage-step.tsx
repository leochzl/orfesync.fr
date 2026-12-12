'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import type { SyncMode } from '@/lib/sync/client';
import { remoteStatus } from '@/lib/sync/client';
import { connectHref, isRemote, PROVIDER_LABEL, REMOTE_PROVIDERS, type RemoteProvider, type RemoteStatus } from '@/lib/sync/remote';
import { goConnect } from '@/components/connecting-overlay';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MODES } from './storage-settings';
import { NextcloudConnect } from './nextcloud-connect';

export type RemoteStatuses = Partial<Record<RemoteProvider, RemoteStatus>>;

/** État des services en ligne (connecté ? disponible sur ce serveur ?), relu à l'ouverture de l'étape. */
export function useRemoteStatuses() {
  const [remote, setRemote] = useState<RemoteStatuses>({});
  useEffect(() => {
    for (const p of REMOTE_PROVIDERS) void remoteStatus(p).then((s) => setRemote((r) => ({ ...r, [p]: s }))).catch(() => {});
  }, []);
  const markConnected = (p: RemoteProvider) => setRemote((r) => ({ ...r, [p]: { configured: true, connected: true, email: r[p]?.email ?? null } }));
  return { remote, markConnected };
}

/** Un service en ligne choisi mais pas encore connecté : on ne peut pas continuer (jamais de demi-état silencieux). */
export const needsConnection = (mode: SyncMode, remote: RemoteStatuses) => isRemote(mode) && !remote[mode]?.connected;

/**
 * Étape « Vos données » de la configuration guidée (docs/4_UI_UX.md §5.1) : mêmes choix que Réglages › Données & synchro,
 * avec la vraie connexion. Google Drive et OneDrive partent sur la page du service puis reviennent ici
 * (`/bienvenue?drive=ok`) ; `beforeLeave` garde les réponses déjà données. Nextcloud se connecte sur place.
 */
export function SetupStorageStep({ mode, onMode, remote, onConnected, beforeLeave }: {
  mode: SyncMode;
  onMode: (m: SyncMode) => void;
  remote: RemoteStatuses;
  onConnected: (p: RemoteProvider) => void;
  beforeLeave: () => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-[13.5px] text-muted-foreground">OrfèSync travaille toujours sur une copie dans cet appareil (l’app marche hors connexion), puis synchronise avec l’endroit choisi. Modifiable ensuite dans Réglages › Données & synchro.</p>
      {MODES.map((m) => {
        const r = isRemote(m.mode) ? remote[m.mode] : undefined;
        const unavailable = !!r && !r.configured;
        const selected = mode === m.mode;
        return (
          <div key={m.mode} className={cn('border', selected && 'border-lav-600 bg-lav-50', unavailable && 'opacity-60')}>
            <button type="button" disabled={unavailable} onClick={() => onMode(m.mode)} className="block w-full p-3 text-left disabled:cursor-not-allowed">
              <p className="font-medium">
                {m.title}
                {r?.connected && <span className="ml-2 inline-flex items-center gap-1 text-[12.5px] font-normal text-success"><CheckCircle2 className="size-3.5" /> Connecté{r.email ? ` · ${r.email}` : ''}</span>}
              </p>
              <p className="text-[13px] text-muted-foreground">{m.text}</p>
              {unavailable && <p className="mt-1 text-[12.5px] text-muted-foreground">Non disponible sur ce serveur pour l’instant.</p>}
            </button>
            {selected && isRemote(m.mode) && !r?.connected && !unavailable && (
              <div className="space-y-2 border-t px-3 py-3 text-[13.5px]">
                {m.mode === 'nextcloud' ? (
                  <NextcloudConnect onConnected={() => onConnected('nextcloud')} />
                ) : (
                  <>
                    <p>Connectez maintenant votre compte {PROVIDER_LABEL[m.mode]} : vous passez sur sa page de connexion, puis vous revenez ici, à cette étape, avec vos réponses.</p>
                    <Button size="sm" onClick={() => { beforeLeave(); goConnect(connectHref(m.mode as RemoteProvider, 'bienvenue')!, PROVIDER_LABEL[m.mode as RemoteProvider]); }}>
                      <ExternalLink /> Connecter maintenant
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
      {needsConnection(mode, remote) && <p className="text-[12.5px] text-muted-foreground">Pour continuer : connectez {PROVIDER_LABEL[mode as RemoteProvider]}, ou choisissez une autre option.</p>}
    </div>
  );
}
