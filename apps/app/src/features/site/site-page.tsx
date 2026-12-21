'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, ExternalLink, Loader2, PanelsTopLeft, RefreshCw, Settings, X } from 'lucide-react';
import { toast } from 'sonner';
import { checkSlug, slugify, SLUG_MESSAGES } from '@orfesync/site-kit';
import { useAccount } from '@/lib/account';
import { useWorkshop } from '@/lib/hooks';
import { workshopName } from '@/lib/domain/workshop';
import { useSetUrlParams } from '@/lib/url-state';
import { BackToList } from '@/components/ui/list-tools';
import { siteApi, type MySite } from '@/lib/site-api';
import { isDemo } from '@/lib/demo/mode';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useHasSiteOffer, useMySite } from './use-my-site';
import { SiteStatusBadge, useBusy } from './site-shared';
import { SiteOverview } from './site-overview';
import { SiteContentForm } from './site-content';
import { SiteCatalogTab } from './site-catalog';
import { SiteOrdersTab } from './site-orders';
import { SiteSettingsTab } from './site-settings';

/** Sections de « Mon site » : une page chacune (/site, /site/commandes…), reliées au groupe « Mon site » du menu. */
export type SiteSection = 'apercu' | 'commandes' | 'produits' | 'contenu' | 'reglages';
/** Ancien nom (onglets) : gardé pour les liens déjà envoyés (`/site?onglet=…`). */
export type SiteTab = SiteSection;
export const sectionHref = (s: SiteSection) => (s === 'apercu' ? '/site' : `/site/${s}`);
const LEGACY_TAB: Record<string, SiteSection> = { 'mise-en-route': 'apercu', contenu: 'contenu', catalogue: 'produits', commandes: 'commandes', reglages: 'reglages' };
const TITLE: Record<SiteSection, string> = { apercu: 'Mon site', commandes: 'Commandes du site', produits: 'Produits en ligne', contenu: 'Pages & photos', reglages: 'Réglages du site' };

/** Mon site (docs/17_SITE_BOUTIQUE.md §4) : activation, puis vue d'ensemble, commandes, produits, contenu, réglages. */
export function SitePage({ section = 'apercu' }: { section?: SiteSection }) {
  const hasOffer = useHasSiteOffer();
  const accountStatus = useAccount((s) => s.status);
  const { status, site, error, load } = useMySite();
  const params = useSearchParams();
  const router = useRouter();
  const setParams = useSetUrlParams();
  const stripeBack = params.get('stripe') === 'retour';

  // Anciens liens à onglets (e-mails, favoris) : vers la page de la section.
  const legacy = section === 'apercu' ? LEGACY_TAB[params.get('onglet') ?? ''] : undefined;
  useEffect(() => {
    if (!legacy) return;
    const q = new URLSearchParams(params.toString());
    q.delete('onglet');
    router.replace(`${sectionHref(legacy)}${q.size ? `?${q}` : ''}`);
  }, [legacy, params, router]);

  useEffect(() => {
    if (hasOffer && !isDemo()) void load();
  }, [hasOffer, load]);

  // Retour de Stripe (activation du compte) : relire l'état chez Stripe, puis le site.
  const handled = useRef(false);
  useEffect(() => {
    if (!stripeBack || !hasOffer || handled.current) return;
    handled.current = true;
    void siteApi.stripeStatus()
      .then((s) => {
        if (s.chargesEnabled) toast.success('Paiements actifs : votre boutique peut encaisser.');
        else if (s.detailsSubmitted) toast.info('Stripe vérifie vos informations : les paiements seront actifs sous peu.');
        else toast.warning('Activation Stripe non terminée : reprenez-la quand vous voulez.');
      })
      .catch(() => {})
      .finally(() => { void load(); setParams({ stripe: null }); });
  }, [stripeBack, hasOffer, load, setParams]);

  if (accountStatus === 'unknown' || legacy) return null;
  if (!hasOffer) {
    return (
      <div className="space-y-5">
        <PageHeader title="Mon site" />
        <Card><EmptyState icon={<PanelsTopLeft />} title="Page réservée à l’offre Site & boutique" action={<Button asChild variant="outline"><Link href="/reglages?onglet=abonnement">Voir mon abonnement</Link></Button>} /></Card>
      </div>
    );
  }
  if (isDemo()) {
    return (
      <div className="space-y-5">
        <PageHeader title="Mon site" />
        <Card><EmptyState icon={<PanelsTopLeft />} title="Indisponible en démonstration" description="Votre site se gère depuis votre compte, connecté à internet." /></Card>
      </div>
    );
  }
  if (status === 'idle' || (status === 'loading' && !site)) {
    return <div className="grid min-h-60 place-items-center text-muted-foreground"><Loader2 className="size-6 animate-spin" /></div>;
  }
  if (status === 'error' && !site) {
    return (
      <div className="space-y-5">
        <PageHeader title={TITLE[section]} />
        <Card><EmptyState title="Impossible de lire votre site" description={error} action={<Button variant="outline" onClick={() => void load()}><RefreshCw /> Réessayer</Button>} /></Card>
      </div>
    );
  }
  if (!site) return <Activation />;
  return <SiteDashboard site={site} section={section} />;
}

function SiteDashboard({ site, section }: { site: MySite; section: SiteSection }) {
  const router = useRouter();
  const host = site.urls.primary.replace(/^https?:\/\//, '');
  const live = site.status === 'live';
  return (
    <div className="space-y-5">
      {(section === 'reglages' || section === 'produits') && <BackToList path="/site" label="Mon site" />}
      <PageHeader
        title={TITLE[section]}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <SiteStatusBadge status={site.status} />
            {live
              ? <a href={site.urls.primary} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all hover:underline">{host} <ExternalLink className="size-3.5 shrink-0" /></a>
              : <span className="break-all">{host}</span>}
          </span>
        }
        actions={
          <>
            {section === 'apercu' && <Button asChild variant="outline"><Link href="/site/reglages"><Settings /> Réglages</Link></Button>}
            <Button asChild variant={section === 'apercu' ? 'default' : 'outline'}><a href={live ? site.urls.primary : site.urls.preview} target="_blank" rel="noreferrer"><ExternalLink /> {live ? 'Voir mon site' : 'Voir l’aperçu'}</a></Button>
          </>
        }
      />
      {section === 'apercu' && <SiteOverview site={site} goTo={(t) => router.push(sectionHref(t))} />}
      {section === 'contenu' && <SiteContentForm site={site} />}
      {section === 'produits' && <SiteCatalogTab site={site} />}
      {section === 'commandes' && <SiteOrdersTab />}
      {section === 'reglages' && <SiteSettingsTab site={site} />}
    </div>
  );
}

// =================================================================== activation
type SlugState = { kind: 'idle' } | { kind: 'checking' } | { kind: 'ok' } | { kind: 'error'; message: string };

function Activation() {
  const w = useWorkshop();
  const name = workshopName(w);
  const [slug, setSlug] = useState(() => slugify(name === 'Mon atelier' ? '' : name));
  const [state, setState] = useState<SlugState>({ kind: 'idle' });
  const { busy, run } = useBusy();
  const set = useMySite((s) => s.set);

  // Vérification en direct : règles locales tout de suite, disponibilité au serveur après 300 ms sans frappe.
  useEffect(() => {
    const local = checkSlug(slug);
    if (!local.ok) { setState(slug ? { kind: 'error', message: SLUG_MESSAGES[local.reason] } : { kind: 'idle' }); return; }
    setState({ kind: 'checking' });
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      siteApi.checkSlug(local.slug, ctrl.signal)
        .then((r) => setState(r.ok ? { kind: 'ok' } : { kind: 'error', message: r.message || SLUG_MESSAGES[r.reason as keyof typeof SLUG_MESSAGES] || SLUG_MESSAGES.taken }))
        .catch((e) => { if (!ctrl.signal.aborted) setState({ kind: 'error', message: (e as Error).message }); });
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [slug]);

  const create = () => run('create', async () => {
    const r = await siteApi.create(slug, name);
    set(r.site);
    toast.success('Votre site est créé. Suivez la mise en route.');
  });

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Mon site" description="Votre site et sa boutique, reliés à l’atelier : catalogue, stock et commandes à jour tout seuls." />
      <Card>
        <CardHeader title="Choisissez l’adresse de votre site" description="Vous pourrez ensuite ajouter votre propre nom de domaine." />
        <CardBody className="space-y-3">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (state.kind === 'ok') void create(); }}>
            <label className="block text-[13px] font-medium" htmlFor="site-slug">Adresse</label>
            <div className="flex items-stretch">
              <span className="hidden items-center border border-r-0 border-foreground/15 bg-muted px-3 text-[13.5px] text-muted-foreground sm:flex">https://</span>
              <Input id="site-slug" autoFocus autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 font-mono" value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} aria-describedby="site-slug-msg" />
              <span className="flex items-center border border-l-0 border-foreground/15 bg-muted px-3 font-mono text-[13.5px] text-muted-foreground">.orfesync.fr</span>
            </div>
            <p id="site-slug-msg" aria-live="polite" className={cn('flex min-h-5 items-center gap-1.5 text-[13px]', state.kind === 'error' ? 'text-danger' : state.kind === 'ok' ? 'text-success' : 'text-muted-foreground')}>
              {state.kind === 'checking' && <><Loader2 className="size-3.5 animate-spin" /> Vérification…</>}
              {state.kind === 'ok' && <><Check className="size-3.5" /> Adresse disponible</>}
              {state.kind === 'error' && <><X className="size-3.5" /> {state.message}</>}
            </p>
            <p className="text-[13px] text-muted-foreground">Ce sous-domaine restera toujours disponible, même avec votre propre nom de domaine. Il ne se change ensuite que par le support.</p>
            <Button type="submit" disabled={state.kind !== 'ok' || !!busy}>{busy && <Loader2 className="animate-spin" />} Créer mon site</Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
