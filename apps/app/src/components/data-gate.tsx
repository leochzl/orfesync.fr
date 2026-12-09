'use client';
import { useEffect, useState } from 'react';
import { useAccount } from '@/lib/account';
import { lastAccountId, useData } from '@/lib/data';
import { ensureDeviceSeries } from '@/lib/domain/workshop';
import { LogoMark } from './logo';

/**
 * Ouvre la base locale du compte connecté (une base IndexedDB par compte et par appareil).
 * Hors ligne, on rouvre la dernière base ouverte sur cet appareil. En développement sans base serveur
 * (auth « disabled »), un compte local « dev » est utilisé.
 */
function accountKey(status: string, id: string | undefined): string | null {
  if (id) return id;
  if (status === 'disabled') return 'dev';
  return lastAccountId();
}

export function DataGate({ children }: { children: React.ReactNode }) {
  const status = useAccount((s) => s.status);
  const userId = useAccount((s) => s.entitlement?.user.id);
  const store = useData((s) => s.store);
  const open = useData((s) => s.open);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const key = accountKey(status, userId);
    if (!key) return setError('Connectez-vous une première fois avec une connexion internet pour ouvrir votre atelier sur cet appareil.');
    void open(key)
      .then((s) => ensureDeviceSeries(s, useData.getState().deviceId))
      .catch((e: Error) => setError(`Impossible d’ouvrir les données de cet appareil : ${e.message}`));
  }, [status, userId, open]);
  if (error) return <div className="grid min-h-dvh place-items-center p-6 text-center text-sm text-muted-foreground">{error}</div>;
  if (!store) return <div className="grid min-h-dvh place-items-center app-halo"><LogoMark className="size-10 animate-pulse" /></div>;
  return <>{children}</>;
}
