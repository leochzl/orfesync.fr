'use client';
import { useEffect } from 'react';
import { create } from 'zustand';
import type { LocalStore } from '@orfesync/db-local';
import { toast } from 'sonner';
import { useAccount } from '@/lib/account';
import { useData } from '@/lib/data';
import { useSync } from '@/lib/sync/client';
import { isDemo } from '@/lib/demo/mode';
import { siteApi, type MySite } from '@/lib/site-api';
import { syncSiteOrders } from '@/lib/domain/site-orders';
import { publishSiteCatalog } from '@/lib/site-publish';

/** Offre Site & boutique (docs/17_SITE_BOUTIQUE.md §2) : seule condition d'affichage de « Mon site ». */
export const useHasSiteOffer = () => useAccount((s) => s.entitlement?.offer === 'site');

interface MySiteState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  site: MySite | null;
  error?: string;
  load: () => Promise<void>;
  set: (site: MySite) => void;
}

/** Mon site tel que le serveur le connaît (lu à l'ouverture de l'écran, remplacé après chaque modification). */
export const useMySite = create<MySiteState>((set) => ({
  status: 'idle',
  site: null,
  load: async () => {
    set((s) => ({ status: s.site ? s.status : 'loading', error: undefined }));
    try {
      const r = await siteApi.get();
      set({ status: 'ready', site: r.site, error: undefined });
    } catch (e) {
      set({ status: 'error', error: (e as Error).message });
    }
  },
  set: (site) => set({ site, status: 'ready' }),
}));

/** Republie le catalogue si l'atelier l'a déjà publié depuis l'app (disponibilités à jour après une vente). */
async function republishIfPublished() {
  const store = useData.getState().store;
  if (!store) return;
  const { site } = await siteApi.get();
  if (site?.catalog?.source !== 'app') return;
  await publishSiteCatalog(store);
  void useMySite.getState().load();
}

/** Une passe d'intégration des commandes du site (voir `syncSiteOrders`). */
export function runSiteOrdersSync(store: LocalStore) {
  return syncSiteOrders(store, {
    fetchPending: async () => (await siteApi.orders(true)).orders,
    consume: (ids) => siteApi.consume(ids),
    after: republishIfPublished,
  });
}

/**
 * Intègre les commandes du site à l'ouverture, au retour du réseau et après chaque synchro (comme les ventes
 * déclarées sur le portail des dépôts). Seulement avec l'offre `site`, en ligne, hors démonstration.
 */
export function useSiteOrdersSync() {
  const store = useData((s) => s.store);
  const lastSyncAt = useSync((s) => s.lastSyncAt);
  const hasOffer = useHasSiteOffer();
  useEffect(() => {
    if (!store || !hasOffer || isDemo()) return;
    const run = () => {
      if (!navigator.onLine) return;
      void runSiteOrdersSync(store).then(({ integrated, conflicts }) => {
        if (integrated) toast.success(integrated > 1 ? `${integrated} commandes du site enregistrées comme ventes` : 'Une commande du site enregistrée comme vente');
        if (conflicts.length) {
          toast.warning(conflicts.length > 1 ? `${conflicts.length} commandes du site à régler` : 'Une commande du site à régler', {
            description: 'Pièce plus disponible à l’atelier : voir Mon site › Commandes.',
            id: 'site-conflicts',
          });
        }
      });
    };
    run();
    window.addEventListener('online', run);
    return () => window.removeEventListener('online', run);
  }, [store, lastSyncAt, hasOffer]);
}

/** Composant sans rendu : à placer une fois dans la coque de l'app. */
export function SiteOrdersSync() {
  useSiteOrdersSync();
  return null;
}
