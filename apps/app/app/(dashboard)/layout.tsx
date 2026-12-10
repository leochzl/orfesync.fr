'use client';
import { OutboxRunner } from '@/features/invoices/outbox-runner';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AuthGate } from '@/components/auth-gate';
import { DataGate } from '@/components/data-gate';
import { AppShell } from '@/components/app-shell';
import { useData } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { useSync } from '@/lib/sync/client';
import { useAccount } from '@/lib/account';
import { ReadOnlyHost } from '@/features/billing/read-only-host';
import { ImportHost } from '@/features/import/data-menu';

function Boot({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const store = useData((s) => s.store);
  const workshop = useWorkshop();
  const start = useSync((s) => s.start);
  const entitlement = useAccount((s) => s.entitlement);
  useEffect(() => {
    if (store && !workshop.configured) router.replace('/bienvenue');
  }, [store, workshop.configured, router]);
  useEffect(() => (store ? start() : undefined), [store, start]);
  useEffect(() => {
    store?.setReadOnly(entitlement?.status === 'read_only' || entitlement?.status === 'suspended');
  }, [store, entitlement?.status]);
  return (
    <AppShell>
      {children}
      <ReadOnlyHost />
      <OutboxRunner />
      <ImportHost />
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
