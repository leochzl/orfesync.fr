'use client';
/**
 * Vue d'ensemble de « Mon site » et son résumé dans « Ma journée » (docs/17_SITE_BOUTIQUE.md §4.1) :
 * ce qui attend (à expédier, à régler, catalogue à republier), les ventes du mois, les dernières commandes.
 */
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { AlertTriangle, ArrowRight, CreditCard, ExternalLink, Globe, Images, PackageCheck, PanelsTopLeft, Scale, Send, Tags, Truck } from 'lucide-react';
import { db, useData } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { siteModels } from '@/lib/domain/site-catalog';
import { groupsChangedSince } from '@/lib/domain/catalog-groups';
import type { MySite } from '@/lib/site-api';
import { Badge, Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn, fmtDate, fmtRelative, money, moneyRound, today as localToday } from '@/lib/utils';
import { SiteSetup } from './site-setup';
import { SiteStatusBadge } from './site-shared';
import { siteActivity, useSiteActivity, type SiteActivity } from './use-site-activity';
import { useMySite } from './use-my-site';
import type { SiteSection } from './site-page';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/** Activité calculée (commandes du serveur + ventes locales), relue à l'ouverture. */
export function useSiteSummary(): { activity: SiteActivity | null; loading: boolean } {
  const { status, orders, pending, load } = useSiteActivity();
  const store = useData((s) => s.store);
  const sales = useTable('posSales');
  useEffect(() => { void load(); }, [load]);
  const activity = useMemo(
    () => (store && status === 'ready' ? siteActivity(store, orders, pending, localToday().slice(0, 7)) : null),
    [store, status, orders, pending, sales], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return { activity, loading: status === 'idle' || status === 'loading' };
}

/** Modèles « En ligne » modifiés depuis la dernière publication (prix, photos, texte). */
export function useCatalogChanges(site: Pick<MySite, 'catalog'> | null): number {
  const models = useTable('models');
  return useMemo(() => {
    if (!site) return 0;
    const online = siteModels(db());
    if (site.catalog?.source !== 'app') return online.length;
    return online.filter((m) => m.updatedAt > site.catalog!.publishedAt).length;
  }, [site, models]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Catégories ou collections modifiées depuis la dernière publication (nom, ordre, activation, présentation). */
export function useGroupChanges(site: Pick<MySite, 'catalog'> | null): boolean {
  const groups = useTable('catalogGroups');
  return useMemo(() => site?.catalog?.source === 'app' && groupsChangedSince(db(), site.catalog.publishedAt), [site, groups]); // eslint-disable-line react-hooks/exhaustive-deps
}

// =================================================================== vue d'ensemble

export function SiteOverview({ site, goTo }: { site: MySite; goTo: (s: SiteSection) => void }) {
  const live = site.status === 'live';

  return (
    <div className="space-y-5">
      {!live && (
        <section className="space-y-3">
          <p className="text-[13.5px] text-muted-foreground">
            {site.blockers.length
              ? <>Encore <b className="text-foreground">{plural(site.blockers.length, 'étape', 'étapes')}</b> avant la mise en ligne. Votre site reste privé d’ici là : seul l’aperçu est visible.</>
              : <>Tout est prêt : vérifiez l’aperçu, puis mettez votre site en ligne.</>}
          </p>
          <SiteSetup site={site} goTo={goTo} />
        </section>
      )}
      {live && <LiveOverview site={site} goTo={goTo} />}
    </div>
  );
}

function LiveOverview({ site, goTo }: { site: MySite; goTo: (s: SiteSection) => void }) {
  const { activity } = useSiteSummary();
  const changes = useCatalogChanges(site);
  const groupChanges = useGroupChanges(site);
  const month = MONTHS[Number(localToday().slice(5, 7)) - 1];
  return (
    <div className="space-y-5">

      <section aria-label="Repères du site" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile href="/site/commandes" label="À expédier" value={activity ? String(activity.toShip.length) : '–'} tone={activity?.toShip.length ? 'primary' : undefined}
          hint={activity?.toShip[0] ? `la plus ancienne : ${fmtDate(activity.toShip[0].paidAt ?? activity.toShip[0].createdAt, 'd MMM')}` : 'rien en attente'} />
        <Tile href="/site/commandes" label={`Ventes en ${month}`} value={activity ? moneyRound(activity.month.totalCents) : '–'}
          hint={activity ? `${plural(activity.month.count, 'commande', 'commandes')}${activity.prevMonth.count ? ` · mois dernier ${moneyRound(activity.prevMonth.totalCents)}` : ''}` : undefined} />
        <Tile href="/site/produits" label="Produits en ligne" value={String(site.catalog?.source === 'app' ? site.catalog.products : 0)} tone={changes || groupChanges ? 'warning' : undefined}
          hint={!changes && groupChanges ? 'catégories ou collections modifiées : à republier' : changes ? `${plural(changes, 'modèle modifié', 'modèles modifiés')} : à republier` : site.catalog?.source === 'app' ? `publié ${fmtRelative(site.catalog.publishedAt)}` : 'catalogue pas encore publié'} />
        <Tile href="/site/reglages" label="Paiements" value={site.stripe.chargesEnabled ? 'Actifs' : site.stripe.connected ? 'À compléter' : 'Non connectés'} tone={site.stripe.chargesEnabled ? undefined : 'warning'}
          hint={site.stripe.chargesEnabled ? 'versés sur votre compte Stripe' : 'Stripe, dans les réglages'} />
      </section>

      {activity && activity.toSettle.length > 0 && (
        <Link href="/site/commandes" className="flex items-center gap-3 border border-danger/40 bg-danger-soft/60 px-4 py-3 text-[13.5px] hover:bg-danger-soft">
          <AlertTriangle className="size-4 shrink-0 text-danger" />
          <span className="flex-1"><b>{plural(activity.toSettle.length, 'commande payée', 'commandes payées')} à régler</b> : une pièce a été vendue ailleurs entre-temps.</span>
          <ArrowRight className="size-4 shrink-0" />
        </Link>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Dernières commandes" icon={<PackageCheck />} action={<Button asChild size="sm" variant="ghost"><Link href="/site/commandes">Tout voir</Link></Button>} />
          {activity?.recent.length ? (
            <CardBody className="divide-y border-t p-0">
              {activity.recent.map((o) => (
                <Link key={o.id} href="/site/commandes" className="flex min-w-0 items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">n° {o.number} · {o.customer.name || o.address?.name || 'Cliente'}</span>
                    <span className="block truncate text-[12.5px] text-muted-foreground">{fmtDate(o.paidAt ?? o.createdAt, 'd MMM')} · {o.lines.map((l) => l.name).join(', ')}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-mono text-[13px]">{money(o.totalCents)}</span>
                    {o.status === 'shipped' ? <Badge tone="success">{o.shipping.pickup ? 'Remise' : 'Expédiée'}</Badge> : <Badge tone="primary">À expédier</Badge>}
                  </span>
                </Link>
              ))}
            </CardBody>
          ) : (
            <CardBody><p className="text-[13.5px] text-muted-foreground">Pas encore de commande. Elles arrivent ici, et deviennent des ventes dans OrfèSync.</p></CardBody>
          )}
        </Card>

        <Card>
          <CardHeader title="Gérer mon site" />
          <CardBody className="divide-y border-t p-0">
            <Shortcut href="/site/produits" icon={<Tags />} title="Produits" sub={changes ? `${plural(changes, 'modification', 'modifications')} à publier` : 'Mettre en ligne, publier le catalogue'} warn={changes > 0} />
            <Shortcut href="/site/contenu" icon={<Images />} title="Pages & photos" sub={site.contentPublishedAt ? `Modifiées le ${fmtDate(site.contentPublishedAt)}` : 'Accueil, à propos, contact, logo'} />
            <Shortcut href="/site/reglages#livraison" icon={<Truck />} title="Livraison" sub={site.settings.shipping.methods.map((m) => m.label).filter(Boolean).join(' · ') || 'Aucun mode'} />
            <Shortcut href="/site/reglages#paiement" icon={<CreditCard />} title="Paiement" sub={site.stripe.chargesEnabled ? 'Stripe : paiements actifs' : 'Stripe à connecter'} warn={!site.stripe.chargesEnabled} />
            <Shortcut href="/site/reglages#legal" icon={<Scale />} title="Informations légales" sub={site.blockers.some((b) => b.kind === 'legal') ? 'À compléter' : 'Mentions, CGV, confidentialité'} warn={site.blockers.some((b) => b.kind === 'legal')} />
            <Shortcut href="/site/reglages#domaines" icon={<Globe />} title="Adresse du site" sub={(site.primaryHost ?? site.urls.subdomain.replace(/^https?:\/\//, ''))} />
          </CardBody>
        </Card>
      </div>

      {(
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-medium text-muted-foreground hover:text-foreground">
            <PanelsTopLeft className="size-4" /> Mise en route et mise hors ligne
          </summary>
          <div className="mt-3"><SiteSetup site={site} goTo={goTo} /></div>
        </details>
      )}
    </div>
  );
}

function Tile({ href, label, value, hint, tone }: { href: string; label: string; value: string; hint?: string; tone?: 'primary' | 'warning' }) {
  return (
    <Link href={href} className={cn('min-w-0 border bg-surface p-4 shadow-sheet hover:border-lav-300', tone === 'primary' && 'border-lav-300 bg-lav-50/60', tone === 'warning' && 'border-warning/40')}>
      <p className="truncate text-[12.5px] text-muted-foreground">{label}</p>
      <p className="display mt-1.5 truncate text-[24px] leading-none tabular">{value}</p>
      {hint ? <p className={cn('mt-1.5 truncate text-[12px] text-muted-foreground', tone === 'warning' && 'text-warning')}>{hint}</p> : null}
    </Link>
  );
}

function Shortcut({ href, icon, title, sub, warn }: { href: string; icon: React.ReactNode; title: string; sub: string; warn?: boolean }) {
  return (
    <Link href={href} className="group flex min-w-0 items-center gap-3 px-5 py-2.5 hover:bg-muted/60 pointer-coarse:py-3">
      <span className="grid size-8 shrink-0 place-items-center border border-lav-200 bg-lav-50 text-lav-600 [&_svg]:size-4">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span className={cn('block truncate text-[12.5px] text-muted-foreground', warn && 'text-warning')}>{sub}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground/50 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}

// =================================================================== Ma journée

/** Carte « Mon site » de Ma journée : le récap (les actions, elles, sont dans « À faire » : `useSiteTodos`). */
export function SiteTodayCard() {
  const { site, status, load } = useMySite();
  useEffect(() => { if (status === 'idle') void load(); }, [status, load]);
  const { activity } = useSiteSummary();
  if (!site) return null;
  const live = site.status === 'live';
  const month = MONTHS[Number(localToday().slice(5, 7)) - 1];
  const stats: [string, string, string?][] = [
    ['À expédier', activity ? String(activity.toShip.length) : '–'],
    [`Ventes en ${month}`, activity ? moneyRound(activity.month.totalCents) : '–', activity ? plural(activity.month.count, 'commande', 'commandes') : undefined],
    ['En ligne', String(site.catalog?.source === 'app' ? site.catalog.products : 0), 'produits'],
  ];
  return (
    <Card>
      <CardHeader title="Mon site" icon={<PanelsTopLeft />}
        description={<span className="inline-flex flex-wrap items-center gap-2"><SiteStatusBadge status={site.status} /><span className="break-all">{(site.primaryHost ?? site.urls.subdomain).replace(/^https?:\/\//, '')}</span></span>}
        action={<Button asChild size="sm" variant="ghost"><Link href="/site">Ouvrir</Link></Button>} />
      {live ? (
        <Link href="/site" className="grid grid-cols-3 divide-x border-t hover:bg-muted/40">
          {stats.map(([label, value, hint]) => (
            <span key={label} className="min-w-0 px-4 py-3">
              <span className="block truncate text-[12px] text-muted-foreground">{label}</span>
              <span className="display mt-1 block truncate text-[20px] leading-none tabular">{value}</span>
              {hint ? <span className="mt-1 block truncate text-[11.5px] text-muted-foreground">{hint}</span> : null}
            </span>
          ))}
        </Link>
      ) : (
        <CardBody className="border-t p-0">
          <Row href="/site" icon={<PanelsTopLeft />} title={site.blockers.length ? `${plural(site.blockers.length, 'étape', 'étapes')} avant la mise en ligne` : 'Prêt à mettre en ligne'} sub="Reprendre la mise en route" tone="primary" />
        </CardBody>
      )}
    </Card>
  );
}

export interface SiteTodo { key: string; tone: 'danger' | 'warning' | 'info'; title: string; sub?: string; href: string; rank: number; kind: 'settle' | 'ship' | 'publish' }

/** Choses à faire du site, pour la liste « À faire » de Ma journée. */
export function useSiteTodos(enabled: boolean): SiteTodo[] {
  const { site, status, load } = useMySite();
  useEffect(() => { if (enabled && status === 'idle') void load(); }, [enabled, status, load]);
  const { activity } = useSiteSummary();
  const changes = useCatalogChanges(site);
  const groupChanges = useGroupChanges(site);
  if (!enabled || !site) return [];
  const out: SiteTodo[] = [];
  if (activity?.toSettle.length) out.push({ key: 'site-settle', kind: 'settle', tone: 'danger', title: `${plural(activity.toSettle.length, 'commande du site', 'commandes du site')} à régler`, sub: 'Payée, mais la pièce a été vendue ailleurs entre-temps.', href: '/site/commandes', rank: 1 });
  if (activity?.toShip.length) {
    out.push({ key: 'site-ship', kind: 'ship', tone: 'warning', title: `Expédier ${plural(activity.toShip.length, 'commande du site', 'commandes du site')}`, sub: activity.toShip.slice(0, 3).map((o) => `n° ${o.number} · ${o.customer.name || o.address?.name || 'cliente'}`).join(' · '), href: '/site/commandes', rank: 3 });
  }
  if ((changes > 0 || groupChanges) && site.catalog?.source === 'app') out.push({ key: 'site-publish', kind: 'publish', tone: 'info', title: 'Republier le catalogue du site', sub: `${changes ? plural(changes, 'modèle en ligne modifié', 'modèles en ligne modifiés') : 'Catégories ou collections modifiées'} depuis la dernière publication.`, href: '/site/produits', rank: 6 });
  return out;
}

function Row({ href, icon, title, sub, tone }: { href: string; icon: React.ReactNode; title: string; sub?: string; tone: 'danger' | 'warning' | 'primary' }) {
  return (
    <Link href={href} className="group flex min-w-0 items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
      <span className={cn('grid size-8 shrink-0 place-items-center border [&_svg]:size-4', tone === 'danger' ? 'border-danger/25 bg-danger-soft text-danger' : tone === 'warning' ? 'border-warning/30 bg-warning-soft text-[oklch(0.5_0.12_65)]' : 'border-lav-200 bg-lav-50 text-lav-600')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {sub ? <span className="block truncate text-[12.5px] text-muted-foreground">{sub}</span> : null}
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground/50 transition group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}
