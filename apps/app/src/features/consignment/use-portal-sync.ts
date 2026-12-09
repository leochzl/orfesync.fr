'use client';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { useData } from '@/lib/data';
import { useSync } from '@/lib/sync/client';
import { syncPortalEvents } from '@/lib/domain/portal';

/** Récupère les ventes déclarées sur le portail à l'ouverture de Confiés, au retour du réseau et après chaque synchro. */
export function usePortalSync() {
  const store = useData((s) => s.store);
  const lastSyncAt = useSync((s) => s.lastSyncAt);
  useEffect(() => {
    if (!store) return;
    const run = () =>
      void syncPortalEvents(store).then(({ applied }) => {
        if (applied) toast.success(applied > 1 ? `${applied} mises à jour reçues du portail boutique` : 'Une mise à jour reçue du portail boutique');
      });
    run();
    window.addEventListener('online', run);
    return () => window.removeEventListener('online', run);
  }, [store, lastSyncAt]);
}
