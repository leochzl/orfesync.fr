'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Database, Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/lib/data';
import { exportEverything } from '@/lib/backup/export';
import { useSync } from '@/lib/sync/client';
import { WorkshopSettings, ModulesSettings, PricingSettingsCard, NumberingSettings } from '@/features/settings/workshop-settings';
import { StorageSettings } from '@/features/settings/storage-settings';
import { SubscriptionSettings } from '@/features/settings/subscription-settings';
import { AccountPasswordCard } from '@/features/settings/account-password';
import { ImportCard } from '@/features/import/import-card';
import { EshopCard } from '@/features/import/eshop-card';
import { TestDataCard } from '@/features/settings/test-data-card';
import { ReferralSettings } from '@/features/settings/referral-settings';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { NativeSelect } from '@/components/ui/input';

export default function Page() {
  return <Suspense><Settings /></Suspense>;
}

const TABS = [
  ['atelier', 'Atelier'],
  ['modules', 'Mes modules'],
  ['prix', 'Mes prix'],
  ['numerotation', 'Numérotation'],
  ['stockage', 'Données & synchro'],
  ['abonnement', 'Abonnement'],
  ['parrainage', 'Parrainage'],
  ['securite', 'Sécurité'],
  ['donnees', 'Import & export'],
  ['test', 'Données de test'],
] as const;

function Settings() {
  const tab = useSearchParams().get('onglet') ?? 'atelier';
  const [current, setCurrent] = useState(tab);
  useEffect(() => setCurrent(tab), [tab]);
  return (
    <div className="min-w-0">
      <PageHeader title="Réglages" />
      <Tabs value={current} onValueChange={setCurrent}>
        <div className="mb-5 md:hidden">
          <NativeSelect value={current} onChange={(e) => setCurrent(e.target.value)}>
            {TABS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </div>
        <div className="hidden md:block">
          <TabsList className="mb-5">
            {TABS.map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}
          </TabsList>
        </div>
        <div className="max-w-3xl">
          <TabsContent value="atelier"><WorkshopSettings /></TabsContent>
          <TabsContent value="modules"><ModulesSettings /></TabsContent>
          <TabsContent value="prix"><PricingSettingsCard /></TabsContent>
          <TabsContent value="numerotation"><NumberingSettings /></TabsContent>
          <TabsContent value="stockage"><StorageSettings /></TabsContent>
          <TabsContent value="abonnement"><SubscriptionSettings /></TabsContent>
          <TabsContent value="parrainage"><ReferralSettings /></TabsContent>
          <TabsContent value="securite"><AccountPasswordCard /></TabsContent>
          <TabsContent value="test"><TestDataCard /></TabsContent>
          <TabsContent value="donnees" className="space-y-6"><EshopCard /><ImportCard /><DataCard /></TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

function DataCard() {
  const router = useRouter();
  const mode = useSync((s) => s.mode);
  return (
    <Card>
      <CardHeader title="Export et appareil" icon={<Database />} />
      <CardBody className="space-y-4 text-[14px]">
        <div>
          <Button onClick={async () => { try { await exportEverything(); useSync.getState().markExported(); toast.success('Sauvegarde enregistrée.'); } catch (e) { toast.error((e as Error).message); } }}><Download /> Tout exporter (.orfe)</Button>
          <p className="mt-1 text-[12.5px] text-muted-foreground">Les exports comptables (CSV) et le livre de police sont dans Ma compta et Registres.</p>
        </div>
        <div className="border-t pt-4">
          <Button variant="outline" className="text-danger" onClick={async () => {
            const warn = mode === 'local' ? '\n\nATTENTION : vos données ne sont que sur cet appareil. Exportez-les d’abord, sinon elles seront perdues.' : '';
            if (!confirm(`Effacer les données de l’atelier de CET appareil ?${warn}`)) return;
            await useData.getState().wipe();
            router.replace('/');
          }}><Trash2 /> Effacer cet appareil</Button>
          <p className="mt-1 text-[12.5px] text-muted-foreground">Pour un appareil prêté ou revendu. La sauvegarde (Cloud, Drive…) n’est pas touchée.</p>
        </div>
      </CardBody>
    </Card>
  );
}
