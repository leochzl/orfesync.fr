'use client';
import { useEffect, useState } from 'react';
import type { LocalStore } from '@orfesync/db-local';
import { useAccount } from '@/lib/account';
import { lastAccountId, useData, workshopOf } from '@/lib/data';
import { isDemo, storeKey } from '@/lib/demo/mode';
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

/** Un seul remplissage par base, même si l'effet est lancé deux fois (mode strict de React en dev). */
const seedRuns = new WeakMap<LocalStore, Promise<void>>();
function seedOnce(s: LocalStore): Promise<void> {
  let run = seedRuns.get(s);
  if (!run) {
    run = import('@/lib/demo/seed').then(({ seedDemo }) => seedDemo(s));
    seedRuns.set(s, run);
  }
  return run;
}

export function DataGate({ children }: { children: React.ReactNode }) {
  const status = useAccount((s) => s.status);
  const userId = useAccount((s) => s.entitlement?.user.id);
  const store = useData((s) => s.store);
  const open = useData((s) => s.open);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const key = accountKey(status, userId);
    if (!key) return setError('Connectez-vous une première fois avec une connexion internet pour ouvrir votre atelier sur cet appareil.');
    void open(storeKey(key))
      .then(async (s) => {
        await ensureDeviceSeries(s, useData.getState().deviceId);
        // Mode démonstration : base séparée, remplie d'un atelier d'exemple à la première ouverture.
        if (isDemo() && !workshopOf(s)?.onboardedAt) {
          setSeeding(true);
          await seedOnce(s);
          setSeeding(false);
        }
        setReady(true);
      })
      .catch((e: Error) => setError(`Impossible d’ouvrir les données de cet appareil : ${e.message}`));
  }, [status, userId, open]);
  if (error) return <div className="grid min-h-dvh place-items-center p-6 text-center text-sm text-muted-foreground">{error}</div>;
  if (seeding) return <div className="grid min-h-dvh place-items-center app-halo text-sm text-muted-foreground"><div className="flex flex-col items-center gap-3"><LogoMark className="size-10 animate-pulse" />Préparation de l’atelier d’exemple…</div></div>;
  if (!store || !ready) return <div className="grid min-h-dvh place-items-center app-halo"><LogoMark className="size-10 animate-pulse" /></div>;
  return <>{children}</>;
}
