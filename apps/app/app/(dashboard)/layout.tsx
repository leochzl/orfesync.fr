'use client';
import { OutboxRunner } from '@/features/invoices/outbox-runner';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { AuthGate } from '@/components/auth-gate';
import { DataGate } from '@/components/data-gate';
import { AppShell } from '@/components/app-shell';
import { useData, workshopOf } from '@/lib/data';
import { isDemo } from '@/lib/demo/mode';
import { useWorkshop } from '@/lib/hooks';
import { useSync } from '@/lib/sync/client';
import { useAccount } from '@/lib/account';
import { ReadOnlyHost } from '@/features/billing/read-only-host';
import { ImportHost } from '@/features/import/data-menu';
import { SiteOrdersSync } from '@/features/site/use-my-site';

function Boot({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const store = useData((s) => s.store);
  const workshop = useWorkshop();
  const start = useSync((s) => s.start);
  const entitlement = useAccount((s) => s.entitlement);
  // Appareil sans atelier : on regarde d'abord la synchro (nouvel iPad, navigateur effacé…) ;
  // le formulaire de départ seulement si rien n'en revient.
  const [fetching, setFetching] = useState(false);
  useEffect(() => {
    if (!store || workshop.configured) return;
    if (isDemo() || !navigator.onLine) { router.replace('/bienvenue'); return; }
    let done = false;
    setFetching(true);
    const finish = () => {
      if (done) return;
      done = true;
      setFetching(false);
      if (!workshopOf(store)?.onboardedAt) router.replace('/bienvenue');
    };
    const off = store.subscribe('workshop', () => { if (workshopOf(store)?.onboardedAt) finish(); });
    void useSync.getState().syncNow().finally(finish);
    return () => { done = true; off(); };
  }, [store, workshop.configured, router]);
  useEffect(() => (store ? start() : undefined), [store, start]);
  useEffect(() => {
    store?.setReadOnly(entitlement?.status === 'read_only' || entitlement?.status === 'suspended');
  }, [store, entitlement?.status]);
  if (fetching) {
    return (
      <div className="grid min-h-svh place-items-center p-6 text-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-primary" />
          <p className="text-[14px]">Récupération de votre atelier…</p>
        </div>
      </div>
    );
  }
  return (
    <AppShell>
      {children}
      <ReadOnlyHost />
      <OutboxRunner />
      <ImportHost />
      <SiteOrdersSync />
    </AppShell>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <DataGate>
        <Boot>{children}</Boot>
      </DataGate>
    </AuthGate>
  );
}
