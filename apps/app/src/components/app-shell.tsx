'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sun, Gem, ShoppingBag, Flame, Hammer, Shapes, Package, ClipboardList, Users, Store, Tent, Receipt, BookLock, Wallet, Globe,
  Settings, Search, Plus, ChevronsLeft, ChevronsRight, ChevronDown, ScanLine, Camera, LifeBuoy, LogOut, FilePlus2, PackagePlus, ShoppingCart, Truck, PanelsTopLeft, ShoppingBasket, Images, Banknote } from 'lucide-react';
import { useData } from '@/lib/data';
import { useAccount, trialDaysLeft, isReadOnly } from '@/lib/account';
import { useWorkshop, useTable } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Logo, LogoMark } from './logo';
import { CommandPalette } from './command-palette';
import { Button } from './ui/button';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from './ui/overlay';
import { confirmDialog } from './ui/confirm';
import { BackupBanner } from './backup-banner';
import { AnnouncementBar } from './announcement-bar';
import { DemoBanner, useDemo } from '@/features/demo/demo';
import { HelpButton, SupportPoller, useHelpBadge } from '@/features/help/help-button';
import { ContactDialog } from '@/features/help/contact-dialog';
import { hiddenModules, isHiddenPath, workshopName } from '@/lib/domain/workshop';
import { today as localToday } from '@/lib/utils';
import { siteActivity as activityOf, useSiteActivity } from '@/features/site/use-site-activity';

/** Largeur ≥ 1024 px : barre latérale complète ; en dessous, rail d'icônes (iPad portrait). */
function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Largeur du tiroir du téléphone (px). */
const drawerWidth = () => Math.min(300, Math.round(window.innerWidth * 0.85));

/**
 * Téléphone : rail d'icônes à gauche ; la poignée en haut du rail se tire vers la droite pour ouvrir le menu complet
 * (les libellés), un toucher l'ouvre aussi. Le tiroir ouvert se repousse vers la gauche pour le fermer.
 * `progress` : 0 = fermé, 1 = ouvert ; `dragging` : le doigt est posé (pas d'animation).
 */
function useDrawerDrag(open: boolean, setOpen: (o: boolean) => void) {
  const [progress, setProgressState] = useState<number | null>(null);
  const progressRef = useRef<number | null>(null);
  const setProgress = (p: number | null) => { progressRef.current = p; setProgressState(p); };
  const start = useRef<{ x: number; y: number; from: number; w: number; horizontal?: boolean; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, from: open ? 1 : 0, w: drawerWidth(), moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (s.horizontal === undefined) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      s.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!s.horizontal) { start.current = null; return; }
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    }
    s.moved = true;
    setProgress(Math.max(0, Math.min(1, s.from + dx / s.w)));
  };
  // Un glisser qui vient de finir : le « click » qui le suit ne doit pas rebasculer le tiroir.
  const dragged = useRef(false);
  const end = () => {
    const s = start.current;
    const p = progressRef.current;
    start.current = null;
    setProgress(null);
    if (s?.moved && p !== null) {
      dragged.current = true;
      setTimeout(() => { dragged.current = false; }, 400);
      setOpen(s.from === 0 ? p > 0.3 : p > 0.7);
    }
  };
  return {
    progress,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onPointerCancel: end,
      // Toucher, clic, clavier : on ouvre au « click » et pas au lever du doigt. Sinon, au toucher, le tiroir
      // s'ouvre au `pointerup` et le `click` qui suit tombe sur le voile qui vient d'apparaître et le referme.
      onClick: () => { if (dragged.current) { dragged.current = false; return; } setOpen(!open); },
    },
    /** Pour le tiroir ouvert : glisser vers la gauche ferme, un toucher ne fait rien (les liens restent cliquables). */
    panelHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onPointerCancel: end,
    },
  };
}

type Badge = 'unpaid' | 'deposits' | 'orders' | 'site';
type NavItem = { href: string; label: string; icon: typeof Sun; badge?: Badge; /** actif seulement sur cette adresse */ exact?: boolean; /** autres écrans qui l'allument */ also?: string[]; /** reste visible même si son module est masqué */ always?: boolean };
type NavGroup = { title?: string; items: NavItem[] };

/**
 * Menu rangé par fréquence des gestes (docs/13_ERGONOMIE.md §9, 2026-12-19) : vendre, le site, l'atelier, la gestion.
 * Un bijou n'a qu'une place : Modèles (le « produit » du site en est un réglage, « En ligne »).
 * Écrans rares rangés sous un autre : Fontes dans Matières, Fournisseurs dans Achats, Produits du site dans
 * la vue d'ensemble (toujours dans ⌘K, et ils allument l'entrée de leur parent).
 * Offre Site & boutique : groupe « Mon site » ; l'ancienne boutique (Squarespace…) y passe tant qu'elle est activée,
 * et la vitrine disparaît (le site la remplace).
 */
function buildNav(siteOffer: boolean): NavGroup[] {
  return [
    { items: [{ href: '/aujourdhui', label: 'Ma journée', icon: Sun }] },
    {
      title: 'Ventes',
      items: [
        // Caisse : vente au comptoir de l'atelier (et en salon) ; même stock que le site, les dépôts et les factures.
        { href: '/salons/caisse', label: 'Caisse', icon: Banknote, always: true },
        { href: '/commandes', label: 'Sur mesure', icon: ClipboardList, badge: 'orders' },
        { href: '/clients', label: 'Clients', icon: Users },
        { href: '/confies', label: 'Confiés', icon: Store, badge: 'deposits' },
        { href: '/salons', label: 'Salons', icon: Tent, exact: true, also: ['/salons/fiche', '/salons/etiquettes'] },
        ...(siteOffer ? [] : [
          { href: '/boutique', label: 'Boutique en ligne', icon: ShoppingCart },
          { href: '/vitrine', label: 'Ma vitrine', icon: Globe },
        ]),
      ],
    },
    ...(siteOffer ? [{
      title: 'Mon site',
      items: [
        { href: '/site', label: 'Vue d’ensemble', icon: PanelsTopLeft, exact: true, also: ['/site/reglages', '/site/produits'] },
        { href: '/site/commandes', label: 'Commandes', icon: ShoppingBasket, badge: 'site' as const },
        { href: '/site/contenu', label: 'Pages & photos', icon: Images },
        { href: '/boutique', label: 'Ancienne boutique', icon: ShoppingCart },
      ],
    }] : []),
    {
      title: 'Atelier',
      items: [
        { href: '/modeles', label: 'Modèles', icon: Shapes },
        { href: '/pieces', label: 'Pièces & stock', icon: Package },
        { href: '/fabrication', label: 'Fabrication', icon: Hammer },
        { href: '/matieres', label: 'Matières', icon: Gem, also: ['/fontes'] },
        { href: '/achats', label: 'Achats & récupérations', icon: ShoppingBag, also: ['/fournisseurs'] },
      ],
    },
    {
      title: 'Gestion',
      items: [
        { href: '/factures', label: 'Factures', icon: Receipt, badge: 'unpaid' },
        { href: '/compta', label: 'Ma compta', icon: Wallet },
        { href: '/registres', label: 'Registres', icon: BookLock },
      ],
    },
  ];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const workshop = useWorkshop();
  const demo = useDemo();
  const { entitlement, signOut, status: accountStatus } = useAccount();
  const trial = trialDaysLeft(entitlement);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const drag = useDrawerDrag(mobileOpen, setMobileOpen);
  const wide = useWide();
  const help = useHelpBadge();
  const hidden = useMemo(() => hiddenModules(workshop), [workshop]);
  const siteOffer = entitlement?.offer === 'site';
  const navGroups = useMemo(() => {
    return buildNav(siteOffer).map((g) => ({ ...g, items: g.items.filter((i) => i.always || !isHiddenPath(i.href, hidden)) })).filter((g) => g.items.length);
  }, [hidden, siteOffer]);
  const siteActivity = useSiteActivity();
  const posSales = useTable('posSales');
  useEffect(() => { if (siteOffer && !demo) void useSiteActivity.getState().load(); }, [siteOffer, demo, path]);
  const siteBadge = useMemo(() => {
    const store = useData.getState().store;
    if (!siteOffer || !store || siteActivity.status !== 'ready') return 0;
    const a = activityOf(store, siteActivity.orders, siteActivity.pending, localToday().slice(0, 7));
    return a.toShip.length + a.toSettle.length;
  }, [siteOffer, siteActivity, posSales]); // eslint-disable-line react-hooks/exhaustive-deps
  const invoices = useTable('invoices');
  const consignments = useTable('consignments');
  const orders = useTable('orders');

  /** Groupes du menu repliés (mémorisé) ; le groupe de l'écran ouvert reste toujours visible. */
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const navRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('ofs-sidebar') === '1');
      setClosedGroups(JSON.parse(localStorage.getItem('ofs-sidebar-groups') ?? '[]'));
    } catch {}
  }, []);
  const toggleGroup = (title: string) => {
    setClosedGroups((g) => {
      const next = g.includes(title) ? g.filter((x) => x !== title) : [...g, title];
      try { localStorage.setItem('ofs-sidebar-groups', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  // Indique qu'il reste des entrées sous la ligne de flottaison (iPad paysage : hauteur courte)
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const check = () => setMoreBelow(nav.scrollHeight - nav.scrollTop - nav.clientHeight > 4);
    check();
    nav.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(nav);
    return () => { nav.removeEventListener('scroll', check); ro.disconnect(); };
  }, [closedGroups, collapsed, navGroups, wide]);
  useEffect(() => {
    setMobileOpen(false);
    // La page défile dans <main> (en-tête vraiment fixe sur iPad) : on revient en haut à chaque écran
    mainRef.current?.scrollTo({ top: 0 });
  }, [path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const today = localToday();
  const badges = useMemo(() => {
    const soon = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
    return {
      unpaid: invoices.filter((i) => !i.deletedAt && i.kind === 'invoice' && i.status === 'issued' && i.dueAt && i.dueAt < today).length,
      deposits: consignments.filter((c) => !c.deletedAt && c.status === 'active' && c.dueDate && c.dueDate <= soon).length,
      orders: orders.filter((o) => !o.deletedAt && o.dueDate && o.dueDate <= today && o.status !== 'delivered' && o.status !== 'cancelled').length,
      site: siteBadge,
    };
  }, [invoices, consignments, orders, today, siteBadge]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem('ofs-sidebar', c ? '0' : '1');
      return !c;
    });
  };

  /** `rail` : rail d'icônes du téléphone (poignée en haut) ; `drawer` : menu complet du téléphone (tiroir). */
  const renderSidebar = (collapsed: boolean, drawer = false, rail = false) => (
    <aside className={cn('flex h-full flex-col gap-2 bg-background p-3', collapsed ? 'w-[68px]' : 'w-[240px]', rail && 'w-12 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:w-16 md:px-2', drawer && 'w-[min(300px,85vw)] pb-[max(0.75rem,env(safe-area-inset-bottom))]')}>
      {rail ? (
        // Poignée : tirer vers la droite (ou toucher) ouvre le menu avec les libellés
        <button type="button" {...drag.handlers} aria-label="Ouvrir le menu" aria-expanded={mobileOpen} data-tour="menu-mobile"
          className="-mx-1 -mt-3 mb-1 flex h-14 shrink-0 touch-none sm:h-16 md:-mx-2 select-none items-center justify-center gap-0.5 border-b text-lav-600 active:bg-lav-50 [-webkit-touch-callout:none]">
          <LogoMark className="size-6" />
          <ChevronsRight className="-mr-1 size-3.5 text-muted-foreground" />
        </button>
      ) : (
      <div className={cn('-mx-3 -mt-3 mb-1 flex h-16 items-center justify-between border-b px-5', collapsed && 'justify-center px-0', drawer && 'h-14 pr-2')}>
        {collapsed ? <LogoMark /> : <Logo />}
        {!collapsed && !drawer && (
          <button onClick={toggleCollapsed} className="hidden rounded-md p-1 pointer-coarse:p-3 text-muted-foreground hover:bg-muted hover:text-foreground lg:block" aria-label="Replier">
            <ChevronsLeft className="size-4" />
          </button>
        )}
        {drawer && (
          <button type="button" onClick={() => setMobileOpen(false)} className="grid size-11 place-items-center text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Fermer le menu">
            <ChevronsLeft className="size-5" />
          </button>
        )}
      </div>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
      <nav ref={drawer || rail ? undefined : navRef} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pt-0.5 pb-2 [scrollbar-width:thin]" aria-label="Menu principal" data-tour={rail || drawer ? undefined : 'menu'}>
        {navGroups.map((g, gi) => {
          const isActive = (i: NavItem) => path === i.href || (!i.exact && path.startsWith(i.href + '/')) || !!i.also?.some((h) => path === h || path.startsWith(h + '/'));
          const hasActive = g.items.some((i) => isActive(i));
          const closed = !!g.title && !collapsed && closedGroups.includes(g.title) && !hasActive;
          const badgeSum = closed ? g.items.reduce((a, i) => a + (i.badge ? badges[i.badge] : 0), 0) : 0;
          return (
          <div key={g.title ?? gi} className="flex flex-col gap-px">
            {g.title && (collapsed
              ? <span aria-hidden className="mx-auto mb-1 h-px w-6 bg-border" />
              : (
                <button type="button" onClick={() => toggleGroup(g.title!)} aria-expanded={!closed} disabled={hasActive} title={hasActive ? undefined : closed ? 'Afficher' : 'Replier'}
                  className="group/g flex items-center gap-1.5 px-3 py-0.5 text-left font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground enabled:hover:text-foreground disabled:cursor-default pointer-coarse:py-1.5">
                  <span className="flex-1">{g.title}</span>
                  {badgeSum > 0 && <span className="grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold normal-case tracking-normal text-white">{badgeSum}</span>}
                  {!hasActive && <ChevronDown className={cn('size-3.5 opacity-0 transition-transform group-hover/g:opacity-100 group-focus-visible/g:opacity-100 pointer-coarse:opacity-60', closed && '-rotate-90 opacity-100')} />}
                </button>
              ))}
            {!closed && g.items.map((item) => {
              const active = isActive(item);
              const count = item.badge ? badges[item.badge] : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex items-center gap-3 border-l-2 border-transparent px-3 py-[5px] pointer-coarse:py-2 text-[13.5px] text-foreground/70 transition-colors hover:bg-lav-50/70 hover:text-foreground',
                    active && 'border-lav-600 bg-lav-50 font-medium text-lav-800 hover:bg-lav-50 hover:text-lav-800',
                    collapsed && 'justify-center px-0',
                    rail && 'h-11 py-0 pointer-coarse:py-0',
                    drawer && 'py-2 pointer-coarse:py-2.5 text-[14px]',
                  )}
                >
                  <item.icon className={cn('size-[17px] shrink-0', active ? 'text-lav-600' : 'text-muted-foreground')} />
                  {!collapsed && <span className="flex-1">{item.label}</span>}
                  {count > 0 && (
                    <span className={cn('grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] font-semibold text-white', collapsed && 'absolute right-1 top-0.5 min-w-4 px-1 text-[10px]')}>{count}</span>
                  )}
                </Link>
              );
            })}
          </div>
          );
        })}
      </nav>
      {!drawer && !rail && moreBelow && (
        <button type="button" aria-label="Voir la suite du menu" onClick={() => navRef.current?.scrollBy({ top: 160, behavior: 'smooth' })}
          className="absolute inset-x-0 bottom-0 flex h-7 items-end justify-center bg-gradient-to-t from-background via-background/90 to-transparent pb-1 text-muted-foreground hover:text-foreground">
          <ChevronDown className="size-4" />
        </button>
      )}
      </div>
      <div className="-mx-3 flex flex-col gap-0.5 border-t px-3 pt-2">
        {collapsed && wide && (
          <button onClick={toggleCollapsed} className="mx-auto mb-1 rounded-md border p-1 pointer-coarse:p-3 text-muted-foreground hover:bg-muted" aria-label="Déplier">
            <ChevronsLeft className="size-4 rotate-180" />
          </button>
        )}
        {/* Aide et Paramètres côte à côte : une ligne de gagnée (iPad paysage) */}
        <div className={cn('flex gap-0.5', collapsed && 'flex-col')}>
        <Link href="/aide" title="Aide & contact" className={cn('relative flex flex-1 items-center gap-2.5 border-l-2 border-transparent px-3 py-1.5 pointer-coarse:py-2 text-[13.5px] text-foreground/70 hover:bg-lav-50/70 hover:text-foreground', path.startsWith('/aide') && 'border-lav-600 bg-lav-50 font-medium text-lav-800 hover:bg-lav-50', collapsed && 'justify-center px-0')}>
          <LifeBuoy className={cn('size-[18px]', path.startsWith('/aide') ? 'text-lav-600' : 'text-muted-foreground')} />
          {!collapsed && <span className="flex-1">Aide</span>}
          {help.unread > 0 && <span className={cn('grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] font-semibold text-white', collapsed && 'absolute right-1 top-0.5 min-w-4 px-1 text-[10px]')}>{help.unread}</span>}
        </Link>
        <Link href="/reglages" title="Réglages" className={cn('flex flex-1 items-center gap-2.5 border-l-2 border-transparent px-3 py-1.5 pointer-coarse:py-2 text-[13.5px] text-foreground/70 hover:bg-lav-50/70 hover:text-foreground', path.startsWith('/reglages') && 'border-lav-600 bg-lav-50 font-medium text-lav-800 hover:bg-lav-50', collapsed && 'justify-center px-0')}>
          <Settings className={cn('size-[18px]', path.startsWith('/reglages') ? 'text-lav-600' : 'text-muted-foreground')} />
          {!collapsed && 'Réglages'}
        </Link>
        </div>
        <div className={cn('mt-1 flex items-center gap-2.5 border bg-surface p-1.5 shadow-sheet', collapsed && 'justify-center border-0 p-0')}>
          <div className="grid size-8 shrink-0 place-items-center border border-lav-200 bg-lav-50 text-[12px] font-semibold text-lav-800">{workshopName(workshop).slice(0, 2).toUpperCase()}</div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium">{workshopName(workshop)}</p>
              <p className="truncate text-[11.5px] text-muted-foreground">{trial !== null ? `Essai : ${trial} jour${trial > 1 ? 's' : ''} restant${trial > 1 ? 's' : ''}` : isReadOnly(entitlement) ? (entitlement?.hasSubscription ? 'Abonnement terminé' : 'Essai terminé') : workshop.preciousMetals ? 'Métaux précieux' : 'Bijoux fantaisie'}</p>
            </div>
          )}
        </div>
        {!collapsed && accountStatus === 'authenticated' && (
          <button type="button" className="mt-1 flex w-full items-center gap-2 px-2 py-1.5 text-left text-[12.5px] text-muted-foreground hover:bg-muted hover:text-foreground pointer-coarse:min-h-11" onClick={async () => {
            if (!(await confirmDialog({ title: 'Se déconnecter ?', description: 'Vos données restent sur cet appareil et dans votre sauvegarde. Il faudra votre e-mail et votre mot de passe pour revenir.', confirmLabel: 'Se déconnecter' }))) return;
            useData.getState().close(); await signOut(); router.replace('/login');
          }}>
            <LogOut className="size-3.5" /> Se déconnecter
          </button>
        )}
      </div>
    </aside>
  );

  return (
    // Hauteur = écran, la page défile dans <main> : l'en-tête et la barre latérale ne bougent jamais (iOS : pas de rebond
    // du body, pas d'en-tête emporté par un tableau trop large). À l'impression, on revient au flux normal.
    <div className="flex h-dvh overflow-hidden bg-background pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [--rail:calc(3rem+env(safe-area-inset-left))] md:[--rail:calc(4rem+env(safe-area-inset-left))] lg:[--rail:0px] print:block print:h-auto print:overflow-visible">
      <SupportPoller />
      <ContactDialog />
      <div className="flex min-h-0 min-w-0 flex-1 print:block">
        {/* ≥ 1024 px (iPad paysage, ordinateur) : barre latérale complète, repliable */}
        <div className="no-print hidden h-full shrink-0 border-r lg:block">{renderSidebar(collapsed || !wide)}</div>
        {/* Téléphone et iPad portrait : rail d'icônes à gauche, toujours là ; sa poignée ouvre le menu complet */}
        <div className="no-print h-full shrink-0 border-r lg:hidden">{renderSidebar(true, false, true)}</div>
        {(() => {
          const p = drag.progress ?? (mobileOpen ? 1 : 0);
          const shown = p > 0 || drag.progress !== null;
          const transition = drag.progress === null ? 'transform 220ms cubic-bezier(0.2, 0.7, 0.2, 1), opacity 220ms' : 'none';
          return (
            <div className={cn('no-print fixed inset-0 z-40 lg:hidden', !shown && 'pointer-events-none')} inert={!mobileOpen && drag.progress === null}>
              <div className="absolute inset-0 bg-black/30" style={{ opacity: p, transition }} onClick={() => setMobileOpen(false)} />
              <div {...drag.panelHandlers} className={cn('absolute inset-y-0 left-0 touch-pan-y border-r [&_*]:touch-pan-y pl-[env(safe-area-inset-left)] bg-background', p > 0 ? 'shadow-pop' : 'shadow-none')}
                style={{ transform: `translateX(${(p - 1) * 100}%)`, transition }}>
                {renderSidebar(false, true)}
              </div>
            </div>
          );
        })()}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col print:block">
          <header className="no-print relative z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-white/90 px-3 shadow-[0_10px_30px_-24px_oklch(0.36_0.12_282/0.5)] backdrop-blur-xl sm:h-16 sm:px-4 lg:px-8">
            <button data-tour="recherche" onClick={() => setCmdOpen(true)} className="flex h-10 min-w-0 flex-1 items-center gap-2.5 border border-foreground/15 bg-white px-3 text-sm text-muted-foreground transition-colors hover:border-foreground/30 sm:max-w-md">
              <Search className="size-4 shrink-0" />
              <span className="flex-1 truncate text-left"><span className="hidden sm:inline">Rechercher une pièce, un client, une facture…</span><span className="sm:hidden">Rechercher</span></span>
              <kbd className="kbd hidden lg:inline-grid">⌘ K</kbd>
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Menu>
                <MenuTrigger asChild>
                  <Button data-tour="nouveau" size="sm" className="group h-10 gap-2.5 px-1 sm:pr-4 pointer-coarse:h-11" aria-label="Nouveau">
                    <span className="grid size-8 place-items-center bg-white/15"><Plus /></span> <span className="hidden sm:inline">Nouveau</span>
                  </Button>
                </MenuTrigger>
                <MenuContent>
                  {/* Geste le plus fréquent au téléphone : photographier un nouveau bijou */}
                  <MenuItem onSelect={() => router.push('/modeles?nouveau=1')}>
                    <Camera /> Modèle (photos d’abord)
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem onSelect={() => router.push('/achats/nouveau?type=fournisseur')}>
                    <ShoppingBag /> Achat de matière
                  </MenuItem>
                  <MenuItem onSelect={() => router.push('/fabrication/lot')}>
                    <PackagePlus /> Lot de fabrication
                  </MenuItem>
                  <MenuItem onSelect={() => router.push('/factures/fiche?nouveau=1')}>
                    <FilePlus2 /> Facture ou devis
                  </MenuItem>
                  {!hidden.has('confies') && (
                    <MenuItem onSelect={() => router.push('/confies/depot?nouveau=1')}>
                      <Store /> Dépôt en boutique
                    </MenuItem>
                  )}
                  {!hidden.has('commandes') && (
                    <MenuItem onSelect={() => router.push('/commandes/fiche?nouveau=1')}>
                      <ClipboardList /> Commande
                    </MenuItem>
                  )}
                  {!hidden.has('compta') && <MenuSeparator />}
                  {!hidden.has('compta') && (
                    <MenuItem onSelect={() => router.push('/compta?onglet=depenses&nouveau=1')}>
                      <Wallet /> Dépense
                    </MenuItem>
                  )}
                </MenuContent>
              </Menu>
              {/* Téléphone : l'aide est dans le rail de gauche (place laissée à la recherche) */}
              <span data-tour="aide" className="hidden sm:inline-flex"><HelpButton className="size-10" /></span>
              
              <Button variant="outline" size="icon" className="size-10 pointer-coarse:size-11 md:hidden" onClick={() => router.push('/scanner')} aria-label="Scanner" title="Scanner">
                <ScanLine />
              </Button>
            </div>
          </header>
          <main id="app-main" ref={mainRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-5 sm:px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] [scrollbar-gutter:stable] sm:pt-6 md:px-6 lg:px-8 lg:py-8 print:overflow-visible"><DemoBanner /><AnnouncementBar />{!demo && <BackupBanner />}{children}</main>
        </div>
      </div>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </div>
  );
}
