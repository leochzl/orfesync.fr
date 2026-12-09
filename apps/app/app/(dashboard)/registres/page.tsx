'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { PoliceTab } from '@/features/registry/police-tab';
import { AssayTab } from '@/features/registry/assay-tab';
import { CertificatesTab } from '@/features/registry/certificates-tab';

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
  return (
    <div className="min-w-0">
      <div className="no-print"><PageHeader title="Registres" description="Livre de police, envois à la garantie et certificats d’authenticité." /></div>
      <Tabs value={current} onValueChange={(v) => { setCurrent(v); router.replace(`/registres?onglet=${v}`, { scroll: false }); }}>
        <TabsList className="no-print mb-5">
          {TABS.map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="police"><PoliceTab /></TabsContent>
        <TabsContent value="garantie"><AssayTab /></TabsContent>
        <TabsContent value="certificats"><CertificatesTab /></TabsContent>
      </Tabs>
    </div>
  );
}
