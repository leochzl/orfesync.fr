'use client';
import { FlaskConical } from 'lucide-react';
import { enterDemo } from '@/features/demo/demo';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { finenessLabel, parseGramsToMg, type Fineness, type Metal } from '@orfesync/metals';
import { OUTSIDE, WORKSHOP } from '@orfesync/stock';
import type { Workshop } from '@orfesync/db-local';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, NativeSelect } from '@/components/ui/input';
import { useData, db } from '@/lib/data';
import { useSync, type SyncMode } from '@/lib/sync/client';
import { DEFAULT_WORKSHOP, saveWorkshop } from '@/lib/domain/workshop';
import { ensureBaseLocations, writeMovements } from '@/lib/domain/journal';
import { useAccount } from '@/lib/account';
import { cn, toCents } from '@/lib/utils';
import { PROVIDER_LABEL, type RemoteProvider } from '@/lib/sync/remote';
import { needsConnection, SetupStorageStep, useRemoteStatuses } from '@/features/settings/setup-storage-step';

/** Réponses gardées le temps d'un aller-retour chez Google ou Microsoft (connexion du stockage, étape « Vos données »). */
const DRAFT_KEY = 'ofs-setup-draft';
const STORAGE_STEP = 2;

const STEPS = ['Votre atelier', 'Métaux précieux', 'Vos données', 'Vos prix', 'Votre compta', 'Premières matières'];

const STARTER: { key: string; name: string; metal: Metal; fineness?: Fineness; form: 'wire' | 'sheet' | 'scrap' | 'grain' | 'other'; precious: boolean }[] = [
  { key: 'ag925-fil', name: 'Argent 925 — fil', metal: 'ag', fineness: 925, form: 'wire', precious: true },
  { key: 'ag925-plaque', name: 'Argent 925 — plaque', metal: 'ag', fineness: 925, form: 'sheet', precious: true },
  { key: 'ag925-debris', name: 'Argent 925 — chutes', metal: 'ag', fineness: 925, form: 'scrap', precious: true },
  { key: 'au750-fil', name: 'Or 750 — fil', metal: 'au', fineness: 750, form: 'wire', precious: true },
  { key: 'au750-debris', name: 'Or 750 — chutes', metal: 'au', fineness: 750, form: 'scrap', precious: true },
  { key: 'au375-fil', name: 'Or 375 — fil', metal: 'au', fineness: 375, form: 'wire', precious: true },
  { key: 'laiton', name: 'Laiton', metal: 'brass', form: 'other', precious: false },
  { key: 'acier', name: 'Acier inoxydable', metal: 'steel', form: 'other', precious: false },
];

/** Configuration guidée (docs/4_UI_UX.md §5.1). Tout reste modifiable dans Réglages. */
export default function Welcome() {
  const router = useRouter();
  const account = useAccount((s) => s.entitlement);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [w, setW] = useState<Partial<Workshop>>({ ...DEFAULT_WORKSHOP, raisonSociale: account?.user.name ?? '' });
  // Google Drive proposé d'abord (docs/4_UI_UX.md §5.1) ; Cloud OrfèSync si Drive n'est pas configuré sur ce serveur.
  const [mode, setMode] = useState<SyncMode>('drive');
  const [hourly, setHourly] = useState('30');
  const [starter, setStarter] = useState<Record<string, string | undefined>>({});
  const set = (p: Partial<Workshop>) => setW((x) => ({ ...x, ...p }));
  const pricing = w.pricing ?? DEFAULT_WORKSHOP.pricing;
  const { remote, markConnected } = useRemoteStatuses();
  useEffect(() => {
    if (mode === 'drive' && remote.drive && !remote.drive.configured) setMode('cloud');
  }, [remote.drive]); // eslint-disable-line react-hooks/exhaustive-deps

  // Retour de la connexion Google Drive / OneDrive : on reprend les réponses et l'étape « Vos données ».
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const p = (['drive', 'onedrive'] as const).find((x) => params.has(x));
    if (!p) return;
    const r = params.get(p);
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as { w: Partial<Workshop>; hourly: string; starter: Record<string, string | undefined> } | null;
      if (d) { setW(d.w); setHourly(d.hourly); setStarter(d.starter); }
    } catch { /* réponses perdues : l'atelier les ressaisit */ }
    sessionStorage.removeItem(DRAFT_KEY);
    setStep(STORAGE_STEP);
    setMode(p);
    if (r === 'ok') {
      markConnected(p);
      toast.success(`${PROVIDER_LABEL[p]} connecté. Vos données s’y synchroniseront à la fin de la configuration.`);
    } else {
      toast.error(r === 'refuse' ? 'Connexion annulée.' : r === 'non-configure' ? `${PROVIDER_LABEL[p]} n’est pas disponible sur ce serveur.` : `Connexion à ${PROVIDER_LABEL[p]} impossible, réessayez ou choisissez une autre option.`);
    }
    window.history.replaceState(null, '', '/bienvenue');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const keepDraft = () => sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ w, hourly, starter }));
  const blocked = step === STORAGE_STEP && needsConnection(mode, remote);

  const finish = async () => {
    setBusy(true);
    try {
      const store = db();
      await saveWorkshop(store, { ...w, raisonSociale: (w.raisonSociale ?? '').trim() || 'Mon atelier', pricing: { ...pricing, hourlyRateCents: toCents(hourly) }, onboardedAt: new Date().toISOString() });
      const chosen = STARTER.filter((m) => starter[m.key] !== undefined && (w.preciousMetals || !m.precious));
      await store.batch((b) => {
        ensureBaseLocations(b, store);
        for (const m of chosen) {
          const mat = b.insert('materials', { kind: 'metal', name: m.name, metal: m.metal, fineness: m.fineness, form: m.form, unit: 'mg' });
          const mg = parseGramsToMg(starter[m.key] ?? '');
          if (mg && mg > 0)
            writeMovements(b, [{ nature: 'adjustment', materialId: mat.id, qty: mg, weightMg: mg, metal: m.metal, fineness: m.fineness, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, note: 'Stock initial' }]);
        }
      });
      await useSync.getState().setMode(mode).catch((e: Error) => toast.error(`Synchro non démarrée (${e.message}). À reprendre dans Réglages › Données & synchro.`));
      toast.success('Votre atelier est prêt.');
      router.replace('/aujourdhui');
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };

  const next = () => (step < STEPS.length - 1 ? setStep(step + 1) : void finish());
  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Étape {step + 1} sur {STEPS.length}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{STEPS[step]}</h1>
        <div className="mt-3 flex gap-1">{STEPS.map((_, i) => <span key={i} className={cn('h-1 flex-1', i <= step ? 'bg-lav-600' : 'bg-border')} />)}</div>
      </div>
      {step === 0 && (
        <div className="flex flex-wrap items-center gap-3 border border-dashed px-4 py-3 text-[13.5px]">
          <FlaskConical className="size-4 shrink-0 text-lav-600" />
          <p className="min-w-[min(100%,16rem)] flex-1">Envie de voir d’abord à quoi ça ressemble ? Ouvrez un atelier fictif déjà rempli, séparé de vos vraies données.</p>
          <Button size="sm" variant="outline" onClick={enterDemo}>Découvrir avec un atelier d’exemple</Button>
        </div>
      )}
      <Card className="space-y-4 p-5">
        {step === 0 && (
          <>
            <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
              <Field label="Votre prénom" hint="Pour vous saluer le matin."><Input value={w.ownerFirstName ?? ''} onChange={(e) => set({ ownerFirstName: e.target.value })} placeholder="Jeanne" autoComplete="given-name" /></Field>
              <Field label="Nom de l’atelier ou nom commercial"><Input value={w.nomCommercial ?? ''} onChange={(e) => set({ nomCommercial: e.target.value })} placeholder="Atelier des Lices" /></Field>
            </div>
            <Field label="Nom et prénom (ou raison sociale)" hint="Apparaît sur vos factures."><Input value={w.raisonSociale ?? ''} onChange={(e) => set({ raisonSociale: e.target.value })} /></Field>
            <Field label="SIRET" hint="Facultatif pour commencer."><Input inputMode="numeric" value={w.siret ?? ''} onChange={(e) => set({ siret: e.target.value.replace(/\s/g, '') })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Statut">
                <NativeSelect value={w.statut} onChange={(e) => set({ statut: e.target.value as Workshop['statut'] })}>
                  <option value="micro">Micro-entreprise</option>
                  <option value="ei">Entreprise individuelle (réel)</option>
                  <option value="societe">Société</option>
                </NativeSelect>
              </Field>
              <Field label="TVA">
                <NativeSelect value={w.vatRegime} onChange={(e) => set({ vatRegime: e.target.value as Workshop['vatRegime'] })}>
                  <option value="franchise">Franchise en base (pas de TVA)</option>
                  <option value="assujetti">Assujettie à la TVA</option>
                </NativeSelect>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem_1fr]">
              <Field label="Adresse"><Input value={w.address?.line1 ?? ''} onChange={(e) => set({ address: { ...w.address, line1: e.target.value } })} /></Field>
              <Field label="Code postal"><Input value={w.address?.postalCode ?? ''} onChange={(e) => set({ address: { ...w.address, postalCode: e.target.value } })} /></Field>
              <Field label="Ville"><Input value={w.address?.city ?? ''} onChange={(e) => set({ address: { ...w.address, city: e.target.value } })} /></Field>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <p className="text-[14px]">Travaillez-vous l’or, l’argent ou le platine ?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {[{ v: true, t: 'Oui, des métaux précieux', d: 'Livre de police, poinçon, fontes et cours des métaux.' }, { v: false, t: 'Non, des bijoux fantaisie', d: 'Fontes et registres masqués (réactivables dans Réglages).' }].map((o) => (
                <button key={String(o.v)} type="button" onClick={() => set({ preciousMetals: o.v })} className={cn('border p-3 text-left', w.preciousMetals === o.v && 'border-lav-600 bg-lav-50')}>
                  <p className="font-medium">{o.t}</p><p className="text-[13px] text-muted-foreground">{o.d}</p>
                </button>
              ))}
            </div>
            {w.preciousMetals && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Poinçon de maître (symbole, lettres)"><Input value={w.hallmark?.letters ?? ''} onChange={(e) => set({ hallmark: { ...w.hallmark, letters: e.target.value } })} placeholder="ex. JM + une étoile" /></Field>
                <Field label="Bureau de garantie"><Input value={w.assayOffice ?? ''} onChange={(e) => set({ assayOffice: e.target.value })} placeholder="ex. Marseille" /></Field>
                <Field label="N° de déclaration d’existence"><Input value={w.declarationExistence?.number ?? ''} onChange={(e) => set({ declarationExistence: { ...w.declarationExistence, number: e.target.value } })} /></Field>
              </div>
            )}
          </>
        )}
        {step === STORAGE_STEP && (
          <SetupStorageStep
            mode={mode}
            onMode={setMode}
            remote={remote}
            beforeLeave={keepDraft}
            onConnected={(p: RemoteProvider) => { markConnected(p); setMode(p); toast.success(`${PROVIDER_LABEL[p]} connecté.`); }}
          />
        )}
        {step === 3 && (
          <>
            <p className="text-[13.5px] text-muted-foreground">Valeurs d’exemple, à adapter : prix de revient = matière + fournitures + temps × taux horaire ; prix pro = revient × coefficient pro ; prix public = revient × coefficient public.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Taux horaire (€)"><Input inputMode="decimal" value={hourly} onChange={(e) => setHourly(e.target.value)} /></Field>
              <Field label="Coefficient pro"><Input inputMode="decimal" value={String(pricing.coefPro).replace('.', ',')} onChange={(e) => set({ pricing: { ...pricing, coefPro: Number(e.target.value.replace(',', '.')) || 0 } })} /></Field>
              <Field label="Coefficient public"><Input inputMode="decimal" value={String(pricing.coefPublic).replace('.', ',')} onChange={(e) => set({ pricing: { ...pricing, coefPublic: Number(e.target.value.replace(',', '.')) || 0 } })} /></Field>
            </div>
            <Field label="Arrondi du prix public">
              <NativeSelect value={pricing.rounding} onChange={(e) => set({ pricing: { ...pricing, rounding: e.target.value as typeof pricing.rounding } })}>
                <option value="none">Aucun</option>
                <option value="euro">À l’euro</option>
                <option value="five">À 5 € près</option>
                <option value="nine">Terminaison en 9 €</option>
              </NativeSelect>
            </Field>
          </>
        )}
        {step === 4 && (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              {([['self', 'Je la fais moi-même'], ['accountant', 'Une experte-comptable']] as const).map(([v, t]) => (
                <button key={v} type="button" onClick={() => set({ accountant: v })} className={cn('border p-3 text-left font-medium', w.accountant === v && 'border-lav-600 bg-lav-50')}>{t}</button>
              ))}
            </div>
            {w.statut === 'micro' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Déclaration URSSAF">
                  <NativeSelect value={w.urssafFrequency} onChange={(e) => set({ urssafFrequency: e.target.value as Workshop['urssafFrequency'] })}>
                    <option value="monthly">Mensuelle</option>
                    <option value="quarterly">Trimestrielle</option>
                  </NativeSelect>
                </Field>
                <Checkbox className="self-end pb-2" checked={!!w.liberatoire} onChange={(e) => set({ liberatoire: e.target.checked })} label="Versement libératoire de l’impôt" />
              </div>
            )}
          </>
        )}
        {step === 5 && (
          <>
            <p className="text-[13.5px] text-muted-foreground">Cochez les matières que vous avez déjà ; indiquez le poids en stock si vous le connaissez (il sera enregistré comme « stock initial »).</p>
            <div className="divide-y border">
              {STARTER.filter((m) => w.preciousMetals || !m.precious).map((m) => {
                const on = starter[m.key] !== undefined;
                return (
                  <div key={m.key} className="flex items-center gap-3 px-3 py-2">
                    <Checkbox checked={on} onChange={(e) => setStarter((s) => ({ ...s, [m.key]: e.target.checked ? '' : undefined }))} label={<span>{m.name} <span className="text-[12px] text-muted-foreground">{finenessLabel(m.metal, m.fineness)}</span></span>} className="flex-1" />
                    {on && <Input className="w-28" inputMode="decimal" placeholder="0,00 g" value={starter[m.key]} onChange={(e) => setStarter((s) => ({ ...s, [m.key]: e.target.value }))} />}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>
      <div className="flex items-center justify-between">
        <Button variant="ghost" disabled={step === 0 || busy} onClick={() => setStep(step - 1)}><ArrowLeft /> Retour</Button>
        <Button disabled={busy || blocked || !useData.getState().store} onClick={next}>
          {busy ? <Loader2 className="animate-spin" /> : step === STEPS.length - 1 ? <Check /> : <ArrowRight />} {step === STEPS.length - 1 ? 'Terminer' : 'Continuer'}
        </Button>
      </div>
    </div>
  );
}
