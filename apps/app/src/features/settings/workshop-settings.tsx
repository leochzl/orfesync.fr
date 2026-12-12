'use client';
import { useEffect, useState } from 'react';
import { Building2, Coins, Hash, LayoutGrid, Save } from 'lucide-react';
import { toast } from 'sonner';
import type { AppModule, Workshop } from '@orfesync/db-local';
import { db, useData } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { MODULE_LABEL, saveWorkshop } from '@/lib/domain/workshop';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, NativeSelect, Switch } from '@/components/ui/input';
import { toCents } from '@/lib/utils';
import { BrandingSettings } from './branding-settings';

function useDraft() {
  const w = useWorkshop();
  const [d, setD] = useState<Partial<Workshop>>(w);
  useEffect(() => setD(w), [w.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<Workshop>) => setD((x) => ({ ...x, ...p }));
  const save = async (patch: Partial<Workshop> = d) => {
    await saveWorkshop(db(), patch);
    toast.success('Réglages enregistrés');
  };
  return { w, d, set, save };
}

export function WorkshopSettings() {
  const { d, set, save } = useDraft();
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Votre atelier" icon={<Building2 />} description="Ces informations apparaissent sur vos factures, reçus, bons de dépôt et certificats." />
        <CardBody>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const { branding: _b, ...rest } = d; void save(rest); }}>
            <Field label="Votre prénom" hint="Pour l’accueil de Ma journée."><Input value={d.ownerFirstName ?? ''} onChange={(e) => set({ ownerFirstName: e.target.value })} autoComplete="given-name" /></Field>
            <Field label="Nom commercial"><Input value={d.nomCommercial ?? ''} onChange={(e) => set({ nomCommercial: e.target.value })} /></Field>
            <Field label="Nom et prénom ou raison sociale"><Input value={d.raisonSociale ?? ''} onChange={(e) => set({ raisonSociale: e.target.value })} required /></Field>
            <Field label="SIRET"><Input value={d.siret ?? ''} onChange={(e) => set({ siret: e.target.value.replace(/\s/g, '') })} /></Field>
            <Field label="Statut">
              <NativeSelect value={d.statut} onChange={(e) => set({ statut: e.target.value as Workshop['statut'] })}>
                <option value="micro">Micro-entreprise</option>
                <option value="ei">Entreprise individuelle (réel)</option>
                <option value="societe">Société</option>
              </NativeSelect>
            </Field>
            <Field label="TVA">
              <NativeSelect value={d.vatRegime} onChange={(e) => set({ vatRegime: e.target.value as Workshop['vatRegime'] })}>
                <option value="franchise">Franchise en base</option>
                <option value="assujetti">Assujettie</option>
              </NativeSelect>
            </Field>
            {d.vatRegime === 'assujetti' && <Field label="N° de TVA intracommunautaire"><Input value={d.tvaIntra ?? ''} onChange={(e) => set({ tvaIntra: e.target.value })} /></Field>}
            <Field label="Adresse" className="sm:col-span-2"><Input value={d.address?.line1 ?? ''} onChange={(e) => set({ address: { ...d.address, line1: e.target.value } })} /></Field>
            <Field label="Code postal"><Input value={d.address?.postalCode ?? ''} onChange={(e) => set({ address: { ...d.address, postalCode: e.target.value } })} /></Field>
            <Field label="Ville"><Input value={d.address?.city ?? ''} onChange={(e) => set({ address: { ...d.address, city: e.target.value } })} /></Field>
            <Field label="E-mail"><Input type="email" value={d.email ?? ''} onChange={(e) => set({ email: e.target.value })} /></Field>
            <Field label="Téléphone"><Input value={d.phone ?? ''} onChange={(e) => set({ phone: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Switch checked={!!d.preciousMetals} onCheckedChange={(v) => set({ preciousMetals: v })} label="Je travaille des métaux précieux (or, argent, platine, palladium)" /></div>
            {d.preciousMetals && (
              <>
                <Field label="Poinçon de maître"><Input value={d.hallmark?.letters ?? ''} onChange={(e) => set({ hallmark: { ...d.hallmark, letters: e.target.value } })} /></Field>
                <Field label="Bureau de garantie"><Input value={d.assayOffice ?? ''} onChange={(e) => set({ assayOffice: e.target.value })} /></Field>
                <Field label="N° de déclaration d’existence"><Input value={d.declarationExistence?.number ?? ''} onChange={(e) => set({ declarationExistence: { ...d.declarationExistence, number: e.target.value } })} /></Field>
                <Field label="Date de la déclaration"><Input type="date" value={d.declarationExistence?.date ?? ''} onChange={(e) => set({ declarationExistence: { ...d.declarationExistence, date: e.target.value } })} /></Field>
              </>
            )}
            <Field label="IBAN (factures)"><Input value={d.invoicing?.iban ?? ''} onChange={(e) => set({ invoicing: { paymentTermsDays: 30, ...d.invoicing, iban: e.target.value } })} /></Field>
            <Field label="Délai de paiement (jours)"><Input type="number" min={0} value={d.invoicing?.paymentTermsDays ?? 30} onChange={(e) => set({ invoicing: { ...d.invoicing, paymentTermsDays: Number(e.target.value) || 0 } })} /></Field>
            <Field label="Pied de facture" className="sm:col-span-2"><Input value={d.invoicing?.footer ?? ''} onChange={(e) => set({ invoicing: { paymentTermsDays: 30, ...d.invoicing, footer: e.target.value } })} /></Field>
            <div className="sm:col-span-2"><Button type="submit"><Save /> Enregistrer</Button></div>
          </form>
        </CardBody>
      </Card>
      <BrandingSettings />
    </div>
  );
}

export function ModulesSettings() {
  const { w, save } = useDraft();
  const hidden = new Set(w.hiddenModules ?? []);
  const toggle = (m: AppModule, show: boolean) => {
    if (m === 'boutique') return void save({ eshop: { ...w.eshop, enabled: show }, hiddenModules: [...hidden].filter((x) => x !== 'boutique') });
    const next = new Set(hidden);
    if (show) next.delete(m);
    else next.add(m);
    void save({ hiddenModules: [...next] });
  };
  return (
    <Card>
      <CardHeader title="Mes modules" icon={<LayoutGrid />} description="Masquez ce dont vous ne vous servez pas : le menu reste court. Rien n’est supprimé." />
      <CardBody className="space-y-2.5">
        {(Object.keys(MODULE_LABEL) as AppModule[]).map((m) => {
          const forced = !w.preciousMetals && (m === 'fontes' || m === 'registres');
          return (
            <div key={m} className="flex items-center justify-between gap-3">
              <span className="text-[14px]">{MODULE_LABEL[m]}{m === 'boutique' && <span className="ml-2 text-[12px] text-muted-foreground">Squarespace, Shopify, WooCommerce, Etsy</span>}{forced && <span className="ml-2 text-[12px] text-muted-foreground">masqué (atelier fantaisie)</span>}</span>
              <Switch checked={!forced && (m === 'boutique' ? !!w.eshop?.enabled : !hidden.has(m))} onCheckedChange={(v) => !forced && toggle(m, v)} />
            </div>
          );
        })}
        <p className="pt-2 text-[12.5px] text-muted-foreground">Ma journée, Matières, Achats, Fabrication, Modèles, Pièces, Clients et Factures sont toujours affichés.</p>
      </CardBody>
    </Card>
  );
}

export function PricingSettingsCard() {
  const { d, set, save } = useDraft();
  const p = d.pricing!;
  const [hourly, setHourly] = useState(String((p.hourlyRateCents ?? 0) / 100).replace('.', ','));
  const num = (v: string) => Number(v.replace(',', '.')) || 0;
  return (
    <Card>
      <CardHeader title="Mes prix" icon={<Coins />} description="Prix de revient = matière + fournitures + temps × taux horaire. Prix pro et prix public = revient × coefficient. Valeurs à votre main : aucune n’est une norme." />
      <CardBody>
        <form className="grid gap-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void save({ ...d, pricing: { ...p, hourlyRateCents: toCents(hourly) } }); }}>
          <Field label="Taux horaire (€)"><Input inputMode="decimal" value={hourly} onChange={(e) => setHourly(e.target.value)} /></Field>
          <Field label="Coefficient pro"><Input inputMode="decimal" defaultValue={String(p.coefPro).replace('.', ',')} onBlur={(e) => set({ pricing: { ...p, coefPro: num(e.target.value) } })} /></Field>
          <Field label="Coefficient public"><Input inputMode="decimal" defaultValue={String(p.coefPublic).replace('.', ',')} onBlur={(e) => set({ pricing: { ...p, coefPublic: num(e.target.value) } })} /></Field>
          <Field label="Arrondi du prix public">
            <NativeSelect value={p.rounding} onChange={(e) => set({ pricing: { ...p, rounding: e.target.value as typeof p.rounding } })}>
              <option value="none">Aucun</option>
              <option value="euro">À l’euro</option>
              <option value="five">À 5 € près</option>
              <option value="nine">Terminaison en 9 €</option>
            </NativeSelect>
          </Field>
          {d.preciousMetals && <Field label="Taux de rachat aux particuliers (% du cours)"><Input type="number" min={0} max={100} value={d.buyBackRatePct ?? 70} onChange={(e) => set({ buyBackRatePct: Number(e.target.value) || 0 })} /></Field>}
          {d.preciousMetals && <Field label="Alerte de perte au feu (%)"><Input inputMode="decimal" defaultValue={String(d.maxMeltLossPct ?? 3).replace('.', ',')} onBlur={(e) => set({ maxMeltLossPct: num(e.target.value) })} /></Field>}
          {d.statut === 'micro' && (
            <>
              <Field label="Déclaration URSSAF">
                <NativeSelect value={d.urssafFrequency} onChange={(e) => set({ urssafFrequency: e.target.value as Workshop['urssafFrequency'] })}>
                  <option value="monthly">Mensuelle</option>
                  <option value="quarterly">Trimestrielle</option>
                </NativeSelect>
              </Field>
              <Checkbox className="self-end pb-2" checked={!!d.liberatoire} onChange={(e) => set({ liberatoire: e.target.checked })} label="Versement libératoire" />
            </>
          )}
          <div className="sm:col-span-3"><Button type="submit"><Save /> Enregistrer</Button></div>
        </form>
      </CardBody>
    </Card>
  );
}

export function NumberingSettings() {
  const series = useTable('deviceSeries');
  const deviceId = useData((s) => s.deviceId);
  const mine = series.find((s) => s.deviceId === deviceId);
  return (
    <Card>
      <CardHeader title="Numérotation" icon={<Hash />} description="Chaque appareil a sa propre série (A, B, C…) : deux appareils hors connexion ne peuvent jamais émettre le même numéro. Exemple : F-A-2026-0001." />
      <CardBody className="space-y-2 text-[14px]">
        <p>Cet appareil : série <strong className="font-mono">{mine?.letter ?? '…'}</strong></p>
        {series.filter((s) => s.deviceId !== deviceId).map((s) => <p key={s.id} className="text-muted-foreground">Série <span className="font-mono">{s.letter}</span> · {s.label}</p>)}
      </CardBody>
    </Card>
  );
}
