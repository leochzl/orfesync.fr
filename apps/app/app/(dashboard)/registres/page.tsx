'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { PoliceTab } from '@/features/registry/police-tab';
import { AssayTab } from '@/features/registry/assay-tab';
import { CertificatesTab } from '@/features/registry/certificates-tab';
import { useTable } from '@/lib/hooks';

export default function Page() {
  return <Suspense><Registers /></Suspense>;
}

const TABS = [
  ['police', 'Livre de police'],
  ['garantie', 'Garantie'],
  ['certificats', 'Certificats'],
] as const;

/** Registres légaux (docs/6_REGISTRES_LEGAUX.md). */
function Registers() {
  const router = useRouter();
  const tab = useSearchParams().get('onglet') ?? 'police';
  const [current, setCurrent] = useState(tab);
  useEffect(() => setCurrent(tab), [tab]);
  // Compteurs utiles sur les onglets : écritures au livre, envois encore à la garantie, certificats émis.
  const registry = useTable('registry');
  const shipments = useTable('assayShipments');
  const certificates = useTable('certificates');
  const counts = useMemo(() => ({
    police: { n: registry.length, strong: false },
    garantie: { n: shipments.filter((s) => s.status !== 'received').length, strong: true },
    certificats: { n: certificates.length, strong: false },
  }), [registry, shipments, certificates]);
  return (
    <div className="min-w-0">
      <div className="no-print"><PageHeader title="Registres" description="Livre de police, envois à la garantie et certificats d’authenticité." /></div>
      <Tabs value={current} onValueChange={(v) => { setCurrent(v); router.replace(`/registres?onglet=${v}`, { scroll: false }); }}>
        <TabsList className="no-print mb-5">
          {TABS.map(([v, l]) => {
            const c = counts[v];
            return (
              <TabsTrigger key={v} value={v} className="inline-flex items-center gap-1.5">
                {l}
                {c.n > 0 && <span title={v === 'garantie' ? 'envois en cours' : undefined} className={c.strong ? 'tabular bg-primary px-1.5 text-[11.5px] text-primary-foreground' : 'tabular text-[12px] font-normal opacity-70'}>{c.n}</span>}
              </TabsTrigger>
            );
          })}
        </TabsList>
        <TabsContent value="police"><PoliceTab /></TabsContent>
        <TabsContent value="garantie"><AssayTab /></TabsContent>
        <TabsContent value="certificats"><CertificatesTab /></TabsContent>
      </Tabs>
    </div>
  );
}
