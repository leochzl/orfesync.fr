'use client';
import { useEffect, useState } from 'react';
import type { LocalStore } from '@orfesync/db-local';
import { useAccount } from '@/lib/account';
import { lastAccountId, useData, workshopOf } from '@/lib/data';
import { DEMO_VERSION, isDemo, storeKey } from '@/lib/demo/mode';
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

/** Démonstration à (re)faire : jamais remplie, remplissage interrompu, ou version plus ancienne que l'actuelle. */
function demoOutdated(s: LocalStore): boolean {
  const w = workshopOf(s);
  return !w?.onboardedAt || (w.demoVersion ?? 1) < DEMO_VERSION;
}
/** Quelque chose a déjà été écrit dans cette base de démonstration (on repart alors d'une base vide : aucun doublon). */
const demoDirty = (s: LocalStore) => !!workshopOf(s) || s.all('models').length > 0 || s.all('materials').length > 0;
function seedOnce(s: LocalStore): Promise<void> {
  let run = seedRuns.get(s);
  if (!run) {
    run = import('@/lib/demo/seed').then(({ seedDemo }) => seedDemo(s));
    seedRuns.set(s, run);
  }
  return run;
}

/** Une seule préparation à la fois (l'effet peut être lancé deux fois en développement). */
let demoPrep: Promise<LocalStore> | null = null;
function prepareDemo(first: LocalStore, name: string, open: (id: string) => Promise<LocalStore>): Promise<LocalStore> {
  demoPrep ??= (async () => {
    let s = first;
    if (demoDirty(s)) {
      if (!name.startsWith('demo_')) throw new Error('base de démonstration attendue');
      await s.destroy();
      useData.setState({ status: 'closed', store: null, accountId: null });
      s = await open(name);
    }
    await ensureDeviceSeries(s, useData.getState().deviceId);
    await seedOnce(s);
    return s;
  })().finally(() => (demoPrep = null));
  return demoPrep;
}

export function DataGate({ children }: { children: React.ReactNode }) {
  const status = useAccount((s) => s.status);
  const userId = useAccount((s) => s.entitlement?.user.id);
  const store = useData((s) => s.store);
  const open = useData((s) => s.open);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [ready, setReady] = useState(false);
  // Entrée ou sortie de la démonstration dans un autre onglet : on recharge, pour ne jamais garder ouverte une base
  // qui ne correspond plus au mode affiché (docs/15_CATALOGUE_DEPOT.md §10).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'ofs-demo') window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => {
    const key = accountKey(status, userId);
    if (!key) return setError('Connectez-vous une première fois avec une connexion internet pour ouvrir votre atelier sur cet appareil.');
    void open(storeKey(key))
      .then(async (first) => {
        let s = first;
        // Mode démonstration : base séparée, remplie d'un atelier d'exemple. Déjà à jour → ouverte telle quelle.
        // Ancienne version ou remplissage interrompu → la base de DÉMONSTRATION est effacée puis refaite (jamais les vraies données).
        if (isDemo() && demoOutdated(s)) {
          setSeeding(true);
          s = await prepareDemo(s, storeKey(key), open);
          setSeeding(false);
        }
        await ensureDeviceSeries(s, useData.getState().deviceId);
        setReady(true);
      })
      .catch((e: Error) => setError(`Impossible d’ouvrir les données de cet appareil : ${e.message}`));
  }, [status, userId, open]);
  if (error) return <div className="grid min-h-dvh place-items-center p-6 text-center text-sm text-muted-foreground">{error}</div>;
  if (seeding) return <div className="grid min-h-dvh place-items-center app-halo text-sm text-muted-foreground"><div className="flex flex-col items-center gap-3"><LogoMark className="size-10 animate-pulse" />Préparation de l’atelier d’exemple…</div></div>;
  if (!store || !ready) return <div className="grid min-h-dvh place-items-center app-halo"><LogoMark className="size-10 animate-pulse" /></div>;
  return <>{children}</>;
}
