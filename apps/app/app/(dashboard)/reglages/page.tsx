'use client';
import { Suspense, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Database, Download, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useData } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { exportEverything } from '@/lib/backup/export';
import { useSync } from '@/lib/sync/client';
import { WorkshopSettings, ModulesSettings, PricingSettingsCard, NumberingSettings } from '@/features/settings/workshop-settings';
import { MetalPricesCard } from '@/features/settings/metal-prices-settings';
import { StorageSettings } from '@/features/settings/storage-settings';
import { SubscriptionSettings } from '@/features/settings/subscription-settings';
import { AccountPasswordCard } from '@/features/settings/account-password';
import { ImportCard } from '@/features/import/import-card';
import { EshopCard } from '@/features/import/eshop-card';
import { TestDataCard } from '@/features/settings/test-data-card';
import { ReferralSettings } from '@/features/settings/referral-settings';
import { SETTINGS_GROUPS, SETTINGS_ITEMS, searchSettings, toSettingsSection, type SettingsSection } from '@/features/settings/sections';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { confirmDialog } from '@/components/ui/confirm';
import { cn } from '@/lib/utils';

export default function Page() {
  return <Suspense><Settings /></Suspense>;
}

/**
 * ≥ 768 px : une seule mise en page montée (menu vertical + section), sinon chaque section existerait en double
 * (et les retours OAuth `?drive=ok` seraient traités deux fois).
 */
const MD = '(min-width: 768px)';
function useMd() {
  return useSyncExternalStore(
    (cb) => { const mq = window.matchMedia(MD); mq.addEventListener('change', cb); return () => mq.removeEventListener('change', cb); },
    () => window.matchMedia(MD).matches,
    () => true,
  );
}

/**
 * Réglages (docs/13_ERGONOMIE.md) : menu vertical groupé à gauche (≥ md), une section à droite ;
 * téléphone : la liste des sections, puis la section choisie avec « ‹ Réglages ». Adresse : `?onglet=<section>`.
 */
function Settings() {
  const md = useMd();
  const sp = useSearchParams();
  const router = useRouter();
  const picked = toSettingsSection(sp.get('onglet'));
  const current: SettingsSection = picked ?? 'atelier';
  const [q, setQ] = useState('');
  const results = searchSettings(q);

  /** Change de section en gardant les autres paramètres (drive=, paiement=…) ; sans section = liste (téléphone). */
  const go = (s?: SettingsSection) => {
    const next = new URLSearchParams(sp.toString());
    if (s) next.set('onglet', s); else next.delete('onglet');
    router.replace(`/reglages${next.size ? `?${next}` : ''}`, { scroll: false });
    setQ('');
    document.getElementById('app-main')?.scrollTo({ top: 0 }); // la page défile dans <main>
  };

  const body: Record<SettingsSection, React.ReactNode> = {
    atelier: <WorkshopSettings />,
    modules: <ModulesSettings />,
    prix: <><PricingSettingsCard /><PricesForMetals /></>,
    numerotation: <NumberingSettings />,
    stockage: <StorageSettings />,
    donnees: <><EshopCard /><ImportCard /><DataCard /></>,
    test: <TestDataCard />,
    securite: <AccountPasswordCard />,
    abonnement: <SubscriptionSettings />,
    parrainage: <ReferralSettings />,
  };
  const meta = SETTINGS_ITEMS.find((i) => i.id === current)!;

  const search = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) go(results[0].id); if (e.key === 'Escape') setQ(''); }}
        placeholder="Rechercher : SIRET, IBAN, Drive…"
        aria-label="Rechercher un réglage"
        className="pl-8 [&::-webkit-search-cancel-button]:hidden"
      />
      {q.trim().length >= 2 && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 border bg-surface shadow-sheet">
          {results.map((r) => (
            <button key={r.id} type="button" onClick={() => go(r.id)} className="flex w-full items-baseline justify-between gap-3 px-3 py-2.5 text-left text-[13.5px] hover:bg-muted/60 pointer-coarse:min-h-11">
              <span className="font-medium">{r.label}</span>
              <span className="shrink-0 text-[12px] text-muted-foreground">{r.group}</span>
            </button>
          ))}
          {results.length === 0 && <p className="px-3 py-2.5 text-[13px] text-muted-foreground">Aucun réglage ne correspond.</p>}
        </div>
      )}
    </div>
  );

  const nav = (mobile: boolean) => (
    <nav aria-label="Sections des réglages" className={mobile ? 'space-y-6' : 'space-y-5'}>
      {SETTINGS_GROUPS.map((g) => (
        <div key={g.label}>
          <p className="mb-1.5 px-2.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{g.label}</p>
          <ul className={cn(mobile && 'divide-y border bg-surface')}>
            {g.items.map((it) => {
              const on = !mobile && it.id === current;
              const Icon = it.icon;
              return (
                <li key={it.id}>
                  <button
                    type="button"
                    onClick={() => go(it.id)}
                    aria-current={on ? 'page' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2.5 border-l-2 border-transparent text-left text-[13.5px] transition-colors',
                      mobile ? 'min-h-12 px-3.5' : 'min-h-9 px-2.5 pointer-coarse:min-h-11',
                      on ? 'border-lav-600 bg-lav-50 font-medium text-lav-800' : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <Icon className={cn('size-4 shrink-0', on ? 'text-lav-600' : 'text-muted-foreground')} />
                    <span className="flex-1 truncate">{it.label}</span>
                    {mobile && <ChevronRight className="size-4 text-muted-foreground" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  if (!md) {
    return (
      <div className="min-w-0">
        {picked ? (
          <>
            <button type="button" onClick={() => go()} className="-ml-1 mb-2 inline-flex min-h-11 items-center gap-1 px-1 text-[14px] text-primary-strong"><ChevronLeft className="size-4" /> Réglages</button>
            <h1 className="display mb-4 text-[26px]">{meta.label}</h1>
            <div className="space-y-6">{body[current]}</div>
          </>
        ) : (
          <>
            <PageHeader title="Réglages" />
            <div className="mb-6">{search}</div>
            {nav(true)}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-[13.5rem_minmax(0,1fr)] gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      {/* Colonne de gauche fixe (titre, recherche, menu) ; seule la section défile. */}
      <aside className="sticky top-0 flex max-h-[calc(100dvh-4rem-3rem)] flex-col gap-4 self-start overflow-y-auto overscroll-contain pb-2 [scrollbar-width:thin] lg:max-h-[calc(100dvh-4rem-4rem)]">
        <h1 className="display text-[30px] leading-tight lg:text-[34px]">Réglages</h1>
        {search}
        {nav(false)}
      </aside>
      <section aria-labelledby="reglage-titre" className="min-w-0 max-w-3xl space-y-6">
        <h2 id="reglage-titre" className="sr-only">{meta.label}</h2>
        {body[current]}
      </section>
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
            const ok = await confirmDialog({
              title: 'Effacer cet appareil ?',
              description: mode === 'local'
                ? 'Vos données ne sont QUE sur cet appareil : sans export préalable (« Tout exporter »), elles seront perdues définitivement.'
                : 'Les données de l’atelier sont retirées de cet appareil. La sauvegarde (Cloud, Drive…) n’est pas touchée : vous les retrouverez en vous reconnectant.',
              confirmLabel: 'Effacer cet appareil',
              danger: true,
              typed: 'EFFACER',
            });
            if (!ok) return;
            await useData.getState().wipe();
            router.replace('/');
          }}><Trash2 /> Effacer cet appareil</Button>
          <p className="mt-1 text-[12.5px] text-muted-foreground">Pour un appareil prêté ou revendu. La sauvegarde (Cloud, Drive…) n’est pas touchée.</p>
        </div>
      </CardBody>
    </Card>
  );
}

/** Cours des métaux : seulement pour les ateliers qui travaillent les métaux précieux. */
function PricesForMetals() {
  const w = useWorkshop();
  return w.preciousMetals ? <MetalPricesCard /> : null;
}
