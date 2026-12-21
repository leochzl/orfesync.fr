'use client';
import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, ExternalLink, Globe, Loader2, Plus, RefreshCw, Save, Scale, Star, Trash2, Truck, Mail } from 'lucide-react';
import { toast } from 'sonner';
import {
  isApexDomain, LEGAL_DISCLAIMER, LEGAL_FIELD_LABELS, missingLegal, normalizeHostname, slugify,
  type LegalField, type LegalInfo, type ShippingMethod, type SiteSettings,
} from '@orfesync/site-kit';
import { useWorkshop } from '@/lib/hooks';
import { domainRecords, siteApi, type MySite, type SiteDomain } from '@/lib/site-api';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, Switch } from '@/components/ui/input';
import { confirmDialog } from '@/components/ui/confirm';
import { cn } from '@/lib/utils';
import { useMySite } from './use-my-site';
import { EuroInput, useBusy } from './site-shared';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Réglages du site : paiement, livraison, informations légales, e-mails, domaines. */
export function SiteSettingsTab({ site }: { site: MySite }) {
  const set = useMySite((s) => s.set);
  const [d, setD] = useState<SiteSettings>(() => clone(site.settings));
  const [base, setBase] = useState(() => JSON.stringify(site.settings));
  useEffect(() => {
    const next = JSON.stringify(site.settings);
    if (next === base) return;
    setD((cur) => (JSON.stringify(cur) === base ? clone(site.settings) : cur));
    setBase(next);
  }, [site.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(d) !== base;
  const { busy, run } = useBusy();
  const save = () => run('save', async () => {
    const r = await siteApi.patch({ settings: d });
    set(r.site);
    setD(clone(r.site.settings));
    setBase(JSON.stringify(r.site.settings));
    toast.success('Réglages enregistrés.');
  });
  const up = (f: (s: SiteSettings) => void) => setD((s) => { const n = clone(s); f(n); return n; });
  const saveBtn = <Button type="submit" disabled={!dirty || !!busy}>{busy === 'save' ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer</Button>;

  return (
    <div className="@container space-y-5">
      <div id="paiement" className="scroll-mt-6"><PaymentCard site={site} /></div>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div id="livraison" className="scroll-mt-6"><ShippingCard d={d} up={up} footer={saveBtn} /></div>
        <div id="legal" className="scroll-mt-6"><LegalCard d={d} up={up} site={site} footer={saveBtn} /></div>
        <Card>
          <CardHeader title="E-mails" icon={<Mail />} description="Adresse qui reçoit « Nouvelle commande » et les messages du formulaire de contact." />
          <CardBody className="space-y-3">
            <Field label="E-mail de notification" hint="Vide : l’e-mail de votre compte OrfèSync."><Input type="email" inputMode="email" value={d.notifyEmail ?? ''} onChange={(e) => up((s) => { s.notifyEmail = e.target.value.trim() || undefined; })} /></Field>
            {saveBtn}
          </CardBody>
        </Card>
      </form>
      <div id="domaines" className="scroll-mt-6"><DomainsCard site={site} /></div>
    </div>
  );
}

// =================================================================== paiement

function PaymentCard({ site }: { site: MySite }) {
  const [state, setState] = useState(site.stripe);
  useEffect(() => setState(site.stripe), [site.stripe]);
  const { busy, run } = useBusy();
  const connect = () => run('connect', async () => { location.href = (await siteApi.stripeConnect()).url; });
  const refresh = () => run('status', async () => { setState(await siteApi.stripeStatus()); void useMySite.getState().load(); });
  const [label, tone] = state.chargesEnabled ? ['Paiements actifs', 'success'] as const : state.connected ? ['Informations à compléter', 'warning'] as const : ['Non connecté', 'neutral'] as const;
  return (
    <Card>
      <CardHeader title="Paiement" icon={<CreditCard />} action={<Badge tone={tone}>{label}</Badge>}
        description="Votre propre compte Stripe : l’argent arrive directement chez vous. Frais Stripe à votre charge, aucune commission OrfèSync." />
      <CardBody className="flex flex-wrap gap-2">
        {!state.chargesEnabled && <Button disabled={!!busy} onClick={() => void connect()}>{busy === 'connect' && <Loader2 className="animate-spin" />} {state.connected ? 'Terminer l’activation' : 'Connecter Stripe'}</Button>}
        {state.connected && <Button variant="outline" disabled={!!busy} onClick={() => void refresh()}>{busy === 'status' ? <Loader2 className="animate-spin" /> : <RefreshCw />} Actualiser l’état</Button>}
        {state.connected && <Button variant="ghost" asChild><a href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer"><ExternalLink /> Tableau de bord Stripe</a></Button>}
      </CardBody>
    </Card>
  );
}

// =================================================================== livraison

const COUNTRIES: [string, string][] = [['FR', 'France'], ['BE', 'Belgique'], ['LU', 'Luxembourg'], ['CH', 'Suisse'], ['MC', 'Monaco'], ['DE', 'Allemagne'], ['IT', 'Italie'], ['ES', 'Espagne'], ['NL', 'Pays-Bas'], ['GB', 'Royaume-Uni']];

function ShippingCard({ d, up, footer }: { d: SiteSettings; up: (f: (s: SiteSettings) => void) => void; footer: React.ReactNode }) {
  const m = d.shipping.methods;
  const setM = (i: number, patch: Partial<ShippingMethod>) => up((s) => { s.shipping.methods[i] = { ...s.shipping.methods[i]!, ...patch }; });
  const add = () => up((s) => {
    const base = 'livraison';
    let id = base;
    for (let k = 2; s.shipping.methods.some((x) => x.id === id); k++) id = `${base}-${k}`;
    s.shipping.methods.push({ id, label: '', priceCents: 0 });
  });
  const other = d.countries.filter((c) => !COUNTRIES.some(([k]) => k === c));
  return (
    <Card>
      <CardHeader title="Livraison" icon={<Truck />} description="Modes proposés au moment de commander, dans cet ordre." />
      <CardBody className="space-y-4">
        {m.map((x, i) => (
          <fieldset key={i} className="@container space-y-3 border p-3">
            <div className="grid gap-3 @[34rem]:grid-cols-[2fr_1fr_1.5fr]">
              <Field label="Nom"><Input value={x.label} required onChange={(e) => setM(i, { label: e.target.value, ...(x.id.startsWith('livraison') && e.target.value.trim() ? { id: uniqueId(m, i, slugify(e.target.value).slice(0, 40)) } : {}) })} /></Field>
              <Field label="Prix"><EuroInput value={x.priceCents} onChange={(c) => setM(i, { priceCents: c ?? 0 })} /></Field>
              <Field label="Délai"><Input placeholder="2 à 4 jours ouvrés" value={x.delay ?? ''} onChange={(e) => setM(i, { delay: e.target.value || undefined })} /></Field>
            </div>
            <div className="grid gap-3 @[34rem]:grid-cols-[1fr_1fr_auto]">
              <Field label="Proposé à partir de" hint="Panier minimum (vide : toujours)"><EuroInput value={x.minSubtotalCents} onChange={(c) => setM(i, { minSubtotalCents: c })} /></Field>
              <Field label="Proposé jusqu’à" hint="Panier maximum (vide : toujours)"><EuroInput value={x.maxSubtotalCents} onChange={(c) => setM(i, { maxSubtotalCents: c })} /></Field>
              <div className="flex items-end justify-between gap-3 @[34rem]:flex-col @[34rem]:items-end">
                <Switch checked={!!x.pickup} onCheckedChange={(v) => setM(i, { pickup: v || undefined })} label="Retrait à l’atelier" />
                <Button type="button" variant="ghost" size="sm" onClick={() => up((s) => { s.shipping.methods.splice(i, 1); })}><Trash2 /> Retirer</Button>
              </div>
            </div>
          </fieldset>
        ))}
        {m.length < 12 && <Button type="button" variant="outline" size="sm" onClick={add}><Plus /> Ajouter un mode de livraison</Button>}
        <div className="grid gap-4 @[34rem]:grid-cols-2">
          <Field label="Livraison offerte dès" hint="Vide : jamais offerte (le retrait reste gratuit s’il l’est)."><EuroInput value={d.shipping.freeFromCents} onChange={(c) => up((s) => { s.shipping.freeFromCents = c; })} /></Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium">Pays desservis</span>
            <div className="flex flex-wrap gap-1.5">
              {COUNTRIES.map(([k, l]) => {
                const on = d.countries.includes(k);
                return (
                  <button key={k} type="button" aria-pressed={on} onClick={() => up((s) => { s.countries = on ? s.countries.filter((c) => c !== k) : [...s.countries, k]; if (!s.countries.length) s.countries = ['FR']; })}
                    className={cn('min-h-9 border px-2.5 text-[13px] pointer-coarse:min-h-11', on ? 'border-primary bg-primary-soft font-medium' : 'hover:bg-muted')}>{l}</button>
                );
              })}
              {other.map((c) => <Badge key={c}>{c}</Badge>)}
            </div>
          </div>
        </div>
        {footer}
      </CardBody>
    </Card>
  );
}

function uniqueId(methods: ShippingMethod[], self: number, wanted: string): string {
  const base = wanted || 'livraison';
  let id = base;
  for (let k = 2; methods.some((x, i) => i !== self && x.id === id); k++) id = `${base}-${k}`;
  return id;
}

// =================================================================== informations légales

const LEGAL_STATUS: [NonNullable<LegalInfo['status']>, string][] = [['micro', 'Micro-entreprise'], ['ei', 'Entreprise individuelle'], ['societe', 'Société'], ['autre', 'Autre']];

function LegalCard({ d, up, site, footer }: { d: SiteSettings; up: (f: (s: SiteSettings) => void) => void; site: MySite; footer: React.ReactNode }) {
  const w = useWorkshop();
  const l = d.legal;
  const missing = new Set<LegalField>(missingLegal(l));
  const setL = (patch: Partial<LegalInfo>) => up((s) => { s.legal = { ...s.legal, ...patch }; });
  const fromWorkshop = () => {
    const addr = [w.address?.line1, w.address?.line2, [w.address?.postalCode, w.address?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    setL({
      ...(w.raisonSociale && !l.businessName ? { businessName: w.raisonSociale } : {}),
      ...(w.nomCommercial && !l.tradeName ? { tradeName: w.nomCommercial } : {}),
      ...(!l.status && w.statut ? { status: w.statut } : {}),
      ...(w.siret && !l.siret ? { siret: w.siret } : {}),
      ...(addr && !l.address ? { address: addr } : {}),
      ...(w.email && !l.email ? { email: w.email } : {}),
      ...(w.phone && !l.phone ? { phone: w.phone } : {}),
      ...(l.vatFranchise === undefined ? { vatFranchise: w.vatRegime !== 'assujetti' } : {}),
      ...(w.tvaIntra && !l.vatNumber ? { vatNumber: w.tvaIntra } : {}),
    });
    toast.info('Champs vides complétés avec les informations de l’atelier.');
  };
  const page = (path: string) => {
    if (site.status === 'live') return `${site.urls.primary}${path}`;
    try { const u = new URL(site.urls.preview); u.pathname = path; return u.toString(); } catch { return `${site.urls.subdomain}${path}`; }
  };
  const lab = (f: LegalField, text?: string) => `${text ?? LEGAL_FIELD_LABELS[f]}${missing.has(f) ? ' *' : ''}`;
  const warn = (f: LegalField) => (missing.has(f) ? 'border-warning' : '');
  return (
    <Card>
      <CardHeader title="Informations légales" icon={<Scale />} description="Elles alimentent les mentions légales, CGV, confidentialité et livraison & retours de votre site."
        action={<Button type="button" variant="outline" size="sm" onClick={fromWorkshop}>Reprendre l’atelier</Button>} />
      <CardBody className="space-y-4">
        <p className="border-l-2 border-warning bg-warning-soft/60 px-3 py-2 text-[13px]">{LEGAL_DISCLAIMER}</p>
        <div className="grid gap-4 @[34rem]:grid-cols-2">
          <Field label={lab('businessName', 'Nom et prénom ou raison sociale')}><Input className={warn('businessName')} value={l.businessName ?? ''} onChange={(e) => setL({ businessName: e.target.value || undefined })} /></Field>
          <Field label="Nom commercial"><Input value={l.tradeName ?? ''} onChange={(e) => setL({ tradeName: e.target.value || undefined })} /></Field>
          <Field label={lab('status')}>
            <NativeSelect className={warn('status')} value={l.status ?? ''} onChange={(e) => setL({ status: (e.target.value || undefined) as LegalInfo['status'] })}>
              <option value="">—</option>
              {LEGAL_STATUS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </NativeSelect>
          </Field>
          {l.status === 'societe' && (
            <>
              <Field label="Forme (SARL, SAS…)"><Input value={l.legalForm ?? ''} onChange={(e) => setL({ legalForm: e.target.value || undefined })} /></Field>
              <Field label="Capital"><Input placeholder="1 000 €" value={l.capital ?? ''} onChange={(e) => setL({ capital: e.target.value || undefined })} /></Field>
            </>
          )}
          <Field label={lab('siret')} hint="14 chiffres."><Input className={cn('font-mono', warn('siret'))} inputMode="numeric" value={l.siret ?? ''} onChange={(e) => setL({ siret: e.target.value.replace(/[^\d ]/g, '') || undefined })} /></Field>
          <Field label="Immatriculation" hint="« RCS Marseille 123 456 789 » ou « RM 13 »."><Input value={l.registry ?? ''} onChange={(e) => setL({ registry: e.target.value || undefined })} /></Field>
          <Field label={lab('address')} className="@[34rem]:col-span-2"><Input className={warn('address')} value={l.address ?? ''} onChange={(e) => setL({ address: e.target.value || undefined })} /></Field>
          <Field label={lab('email')}><Input className={warn('email')} type="email" inputMode="email" value={l.email ?? ''} onChange={(e) => setL({ email: e.target.value || undefined })} /></Field>
          <Field label="Téléphone"><Input type="tel" value={l.phone ?? ''} onChange={(e) => setL({ phone: e.target.value || undefined })} /></Field>
          <Field label={lab('director')}><Input className={warn('director')} value={l.director ?? ''} onChange={(e) => setL({ director: e.target.value || undefined })} /></Field>
          <Field label="TVA">
            <NativeSelect value={l.vatFranchise === false ? 'no' : 'yes'} onChange={(e) => setL({ vatFranchise: e.target.value === 'yes' })}>
              <option value="yes">Franchise en base (pas de TVA facturée)</option>
              <option value="no">TVA facturée</option>
            </NativeSelect>
          </Field>
          {l.vatFranchise === false && <Field label="N° de TVA intracommunautaire"><Input value={l.vatNumber ?? ''} onChange={(e) => setL({ vatNumber: e.target.value || undefined })} /></Field>}
          <Field label={lab('mediator')} hint="Service de médiation choisi par l’entreprise (à vérifier de votre côté)."><Input className={warn('mediator')} value={l.mediator?.name ?? ''} onChange={(e) => setL({ mediator: e.target.value ? { ...l.mediator, name: e.target.value } : undefined })} /></Field>
          <Field label="Site du médiateur"><Input type="url" inputMode="url" placeholder="https://…" value={l.mediator?.url ?? ''} disabled={!l.mediator?.name} onChange={(e) => l.mediator && setL({ mediator: { ...l.mediator, url: e.target.value || undefined } })} /></Field>
          <Field label="Délai de rétractation (jours)" hint="14 jours au moins."><Input type="number" min={14} max={365} value={l.withdrawalDays ?? 14} onChange={(e) => setL({ withdrawalDays: Math.max(14, Number(e.target.value) || 14) })} /></Field>
        </div>
        {missing.size > 0 && <p className="text-[12.5px] text-warning">* Nécessaire avant la mise en ligne.</p>}
        <p className="text-[12.5px] text-muted-foreground">Hébergeur indiqué dans les mentions légales : {d.host.name}, {d.host.address}.</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {[['/mentions-legales', 'Mentions légales'], ['/cgv', 'CGV'], ['/confidentialite', 'Confidentialité'], ['/livraison-retours', 'Livraison & retours']].map(([p, t]) => (
            <a key={p} href={page(p!)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{t} <ExternalLink className="size-3" /></a>
          ))}
        </div>
        {footer}
      </CardBody>
    </Card>
  );
}

// =================================================================== domaines

const DOMAIN_STATUS: Record<string, [string, 'neutral' | 'warning' | 'success' | 'danger']> = {
  pending_dns: ['En attente du DNS', 'warning'],
  pending_ssl: ['Certificat en cours', 'warning'],
  active: ['Actif', 'success'],
  error: ['Erreur', 'danger'],
};

function DomainsCard({ site }: { site: MySite }) {
  const set = useMySite((s) => s.set);
  const load = useMySite((s) => s.load);
  const [raw, setRaw] = useState('');
  const host = raw.trim() ? normalizeHostname(raw) : null;
  const apex = !!host && isApexDomain(host);
  const { busy, run } = useBusy();
  const add = () => run('add', async () => {
    if (!host) throw new Error('Adresse invalide : par exemple www.votre-atelier.fr');
    await siteApi.addDomain(host);
    setRaw('');
    await load();
    toast.success('Domaine ajouté : posez maintenant l’enregistrement DNS indiqué.');
  });
  const check = (h: string) => run(`check:${h}`, async () => {
    const r = await siteApi.checkDomain(h);
    await load();
    const [label] = DOMAIN_STATUS[r.domain.status] ?? [r.domain.status];
    if (r.domain.status === 'active') toast.success(`${h} est actif.`); else toast.info(`${h} : ${label.toLowerCase()}. La propagation DNS peut prendre quelques heures.`);
  });
  const remove = async (h: string) => {
    if (!(await confirmDialog({ title: `Retirer ${h} ?`, description: 'Votre site restera accessible à son adresse OrfèSync. Pensez à retirer l’enregistrement DNS chez votre registrar.', confirmLabel: 'Retirer', danger: true }))) return;
    await run(`rm:${h}`, async () => { await siteApi.removeDomain(h); await load(); });
  };
  const primary = (h: string | null) => run(`primary:${h}`, async () => { set((await siteApi.setPrimary(h)).site); toast.success(h ? `${h} est maintenant l’adresse principale.` : 'Adresse OrfèSync rétablie comme adresse principale.'); });
  const subHost = site.urls.subdomain.replace(/^https?:\/\//, '');
  return (
    <Card>
      <CardHeader title="Adresses du site" icon={<Globe />} description="Votre sous-domaine OrfèSync est permanent ; un nom de domaine personnel est facultatif." />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 border p-3 text-[13.5px]">
          <span className="min-w-0 flex-1 break-all font-mono">{subHost}</span>
          <Badge tone="success">Permanent</Badge>
          {site.primaryHost ? <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => void primary(null)}>Utiliser comme adresse principale</Button> : <Badge tone="primary"><Star className="size-3" /> Principale</Badge>}
        </div>
        {site.domains.map((dm) => <DomainRow key={dm.hostname} d={dm} isPrimary={site.primaryHost === dm.hostname} busy={busy} onCheck={() => void check(dm.hostname)} onRemove={() => void remove(dm.hostname)} onPrimary={() => void primary(dm.hostname)} />)}
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <label htmlFor="site-domain" className="text-[13px] font-medium">Ajouter un nom de domaine</label>
          <div className="flex flex-wrap gap-2">
            <Input id="site-domain" className="min-w-0 flex-1 basis-56 font-mono" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="www.votre-atelier.fr" value={raw} onChange={(e) => setRaw(e.target.value)} />
            <Button type="submit" variant="outline" disabled={!host || !!busy}>{busy === 'add' ? <Loader2 className="animate-spin" /> : <Plus />} Ajouter</Button>
          </div>
          {raw.trim() && !host && <p className="text-[12.5px] text-danger">Adresse invalide : par exemple www.votre-atelier.fr</p>}
          {apex && <p className="text-[12.5px] text-warning">Domaine nu : la plupart des registrars n’acceptent pas d’enregistrement CNAME à la racine. Ajoutez plutôt <b className="font-mono">www.{host}</b>, et redirigez <span className="font-mono">{host}</span> vers <span className="font-mono">www.{host}</span> chez votre registrar.</p>}
        </form>
      </CardBody>
    </Card>
  );
}

function DomainRow({ d, isPrimary, busy, onCheck, onRemove, onPrimary }: { d: SiteDomain; isPrimary: boolean; busy: string | null; onCheck: () => void; onRemove: () => void; onPrimary: () => void }) {
  const [label, tone] = DOMAIN_STATUS[d.status] ?? [d.status, 'neutral'];
  const records = domainRecords(d);
  return (
    <div className="space-y-3 border p-3 text-[13.5px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 break-all font-mono font-medium">{d.hostname}</span>
        <Badge tone={tone}>{d.status === 'active' && <CheckCircle2 className="size-3" />}{label}</Badge>
        {isPrimary && <Badge tone="primary"><Star className="size-3" /> Principale</Badge>}
      </div>
      {d.status !== 'active' && (
        <div className="space-y-1.5">
          <p className="text-muted-foreground">Chez votre registrar (OVH, Gandi, IONOS…), ajoutez :</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[22rem] border text-[12.5px]">
              <thead className="bg-muted text-left text-muted-foreground"><tr><th className="px-2 py-1 font-medium">Type</th><th className="px-2 py-1 font-medium">Nom</th><th className="px-2 py-1 font-medium">Valeur</th></tr></thead>
              <tbody>{records.map((r, i) => <tr key={i} className="border-t font-mono"><td className="px-2 py-1">{r.type}</td><td className="break-all px-2 py-1 select-all">{r.name}</td><td className="break-all px-2 py-1 select-all">{r.value}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
      {d.error && <p className="text-[12.5px] text-danger">{d.error}</p>}
      <div className="flex flex-wrap gap-2">
        {d.status !== 'active' && <Button size="sm" variant="outline" disabled={!!busy} onClick={onCheck}>{busy === `check:${d.hostname}` ? <Loader2 className="animate-spin" /> : <RefreshCw />} Vérifier</Button>}
        {d.status === 'active' && !isPrimary && <Button size="sm" variant="outline" disabled={!!busy} onClick={onPrimary}><Star /> Utiliser comme adresse principale</Button>}
        <Button size="sm" variant="ghost" disabled={!!busy} onClick={onRemove}><Trash2 /> Retirer</Button>
      </div>
    </div>
  );
}
