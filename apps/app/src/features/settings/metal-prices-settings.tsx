'use client';
import { useEffect, useRef, useState } from 'react';
import { Coins, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { METAL_LABEL, PRECIOUS_METALS, type PreciousMetal } from '@orfesync/metals';
import type { Workshop } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useWorkshop } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { saveWorkshop } from '@/lib/domain/workshop';
import { MANUAL_SOURCE } from '@/lib/domain/metal-prices';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fmtDate, money, toCents, today } from '@/lib/utils';

/** Ancre de la carte : Ma journée (« Cours du jour › Modifier », « Mettre à jour les cours ») y mène directement. */
export const METAL_PRICES_HREF = '/reglages?onglet=prix#cours';

/**
 * Cours des métaux (docs/2_ARCHITECTURE.md §9.4) : cours automatique s'il existe, saisie manuelle en € par gramme
 * de métal pur, datée du jour, retour au cours automatique. Tout s'enregistre sur l'appareil : marche hors connexion.
 */
export function MetalPricesCard() {
  const w = useWorkshop();
  const { automatic, byMetal } = useMetalPrices();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (location.hash === '#cours') ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);
  const manual = w.manualPrices ?? {};

  const saveManual = async (next: Workshop['manualPrices']) => {
    await saveWorkshop(db(), { manualPrices: next });
  };
  const setPrice = async (m: PreciousMetal, value: string) => {
    const cents = toCents(value.replace(/\s|€/g, ''));
    if (cents <= 0) return void toast.error('Indiquez un cours en euros par gramme, par ex. 72,50.');
    await saveManual({ ...manual, [m]: { pricePerGramCents: cents, date: today() } });
    toast.success(`Cours ${METAL_LABEL[m].toLowerCase()} enregistré : ${money(cents)} /g`);
  };
  const backToAuto = async (m: PreciousMetal) => {
    const rest = { ...manual };
    delete rest[m];
    await saveManual(rest);
    toast.success(automatic[m] ? `${METAL_LABEL[m]} : retour au cours automatique.` : `${METAL_LABEL[m]} : cours saisi effacé.`);
  };

  return (
    <div ref={ref} id="cours" className="scroll-mt-20">
      <Card>
        <CardHeader
          title="Cours des métaux"
          icon={<Coins />}
          description="En euros par gramme de métal pur. Ils servent aux prix de rachat suggérés et à la valeur du stock au cours. Le cours le plus récent l’emporte : un cours saisi ici sert jusqu’à l’arrivée d’un cours automatique plus récent (le même jour, le vôtre l’emporte). À vérifier auprès de votre fondeur ou de votre affineur avant un rachat."
        />
        <CardBody className="divide-y p-0">
          {PRECIOUS_METALS.map((m) => (
            <MetalRow
              key={m}
              metal={m}
              auto={automatic[m]}
              manual={manual[m]}
              inUse={byMetal[m]?.source === MANUAL_SOURCE ? 'manual' : byMetal[m] ? 'auto' : null}
              onSave={(v) => setPrice(m, v)}
              onReset={() => backToAuto(m)}
            />
          ))}
        </CardBody>
      </Card>
    </div>
  );
}

function MetalRow({ metal, auto, manual, inUse, onSave, onReset }: {
  metal: PreciousMetal;
  auto?: { date: string; pricePerGramCents: number; source: string };
  manual?: { date: string; pricePerGramCents: number };
  inUse: 'manual' | 'auto' | null;
  onSave: (v: string) => Promise<void>;
  onReset: () => Promise<void>;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { toast.error((e as Error).message); } setBusy(false); };
  const label = METAL_LABEL[metal];
  return (
    <div className="space-y-2 px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{label}</span>
        {inUse === 'manual' && <Badge tone="primary">Utilisé : votre saisie</Badge>}
        {inUse === 'auto' && <Badge tone="success">Utilisé : cours automatique</Badge>}
        {inUse === null && <Badge>Aucun cours</Badge>}
      </div>
      <div className="grid gap-1 text-[13px] text-muted-foreground">
        <p>
          Automatique :{' '}
          {auto ? <><span className="font-mono text-foreground">{money(auto.pricePerGramCents)} /g</span> · {fmtDate(auto.date, 'd MMM yyyy')} · {auto.source}</> : 'aucun reçu sur cet appareil'}
        </p>
        {manual && (
          <p>
            Votre saisie : <span className="font-mono text-foreground">{money(manual.pricePerGramCents)} /g</span> · le {fmtDate(manual.date, 'd MMM yyyy')}
            {inUse === 'auto' ? ' · remplacée par un cours automatique plus récent' : ''}
          </p>
        )}
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => { e.preventDefault(); void run(async () => { await onSave(value); setValue(''); }); }}
      >
        <div className="relative w-40">
          <Input
            inputMode="decimal"
            aria-label={`Cours ${label.toLowerCase()} en euros par gramme de métal pur`}
            placeholder={manual ? String(manual.pricePerGramCents / 100).replace('.', ',') : auto ? String(auto.pricePerGramCents / 100).replace('.', ',') : '0,00'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="pr-12 font-mono"
          />
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-[12px] text-muted-foreground">€ /g</span>
        </div>
        <Button size="sm" disabled={busy || !value.trim()}><Save /> Enregistrer</Button>
        {manual && (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void run(onReset)}>
            <RotateCcw /> {auto ? 'Revenir au cours automatique' : 'Effacer ma saisie'}
          </Button>
        )}
      </form>
    </div>
  );
}
