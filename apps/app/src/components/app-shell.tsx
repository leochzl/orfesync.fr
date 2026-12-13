'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sun, Gem, ShoppingBag, Flame, Hammer, Shapes, Package, ClipboardList, Users, Store, Tent, Receipt, BookLock, Wallet, Globe,
  Settings, Search, Plus, ChevronsLeft, ChevronDown, Menu as MenuIcon, ScanLine, LifeBuoy, LogOut, FilePlus2, PackagePlus, ShoppingCart, Truck } from 'lucide-react';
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

/** Barre d'onglets du téléphone (< 768 px) : docs/4_UI_UX.md §3. */
const TABS = [
  { href: '/aujourdhui', label: 'Ma journée', icon: Sun },
  { href: '/pieces', label: 'Pièces', icon: Package },
  { href: '/scanner', label: 'Scanner', icon: ScanLine },
  { href: '/factures', label: 'Ventes', icon: Receipt, badge: 'unpaid' as const },
];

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

type Badge = 'unpaid' | 'deposits' | 'orders';
/** Menu rangé par usage (docs/4_UI_UX.md §3). */
const NAV_GROUPS: { title?: string; items: { href: string; label: string; icon: typeof Sun; badge?: Badge }[] }[] = [
  { items: [{ href: '/aujourdhui', label: 'Ma journée', icon: Sun }] },
  {
    title: 'Atelier',
    items: [
      { href: '/matieres', label: 'Matières', icon: Gem },
      { href: '/achats', label: 'Achats & récupérations', icon: ShoppingBag },
      { href: '/fournisseurs', label: 'Fournisseurs', icon: Truck },
      { href: '/fontes', label: 'Fontes', icon: Flame },
      { href: '/fabrication', label: 'Fabrication', icon: Hammer },
    ],
  },
  {
    title: 'Catalogue',
    items: [
      { href: '/modeles', label: 'Modèles', icon: Shapes },
      { href: '/pieces', label: 'Pièces & stock', icon: Package },
    ],
  },
  {
    title: 'Ventes',
    items: [
      { href: '/commandes', label: 'Commandes', icon: ClipboardList, badge: 'orders' },
      { href: '/clients', label: 'Clients', icon: Users },
      { href: '/confies', label: 'Confiés', icon: Store, badge: 'deposits' },
      { href: '/salons', label: 'Salons', icon: Tent },
      { href: '/boutique', label: 'Boutique en ligne', icon: ShoppingCart },
      { href: '/factures', label: 'Factures', icon: Receipt, badge: 'unpaid' },
    ],
  },
  {
    title: 'Administratif',
    items: [
      { href: '/registres', label: 'Registres', icon: BookLock },
      { href: '/compta', label: 'Ma compta', icon: Wallet },
      { href: '/vitrine', label: 'Ma vitrine', icon: Globe },
    ],
  },
];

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
  const wide = useWide();
  const help = useHelpBadge();
  const hidden = useMemo(() => hiddenModules(workshop), [workshop]);
  const navGroups = useMemo(() => {
    return NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !isHiddenPath(i.href, hidden)) })).filter((g) => g.items.length);
  }, [hidden]);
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
    };
  }, [invoices, consignments, orders, today]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem('ofs-sidebar', c ? '0' : '1');
      return !c;
    });
  };

  const renderSidebar = (collapsed: boolean, drawer = false) => (
    <aside className={cn('flex h-full flex-col gap-2 bg-background p-3', collapsed ? 'w-[68px]' : 'w-[240px]', drawer && 'w-[min(300px,85vw)] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]')}>
      <div className={cn('-mx-3 -mt-3 mb-1 flex h-16 items-center justify-between border-b px-5', collapsed && 'justify-center px-0')}>
        {collapsed ? <LogoMark /> : <Logo />}
        {!collapsed && !drawer && (
          <button onClick={toggleCollapsed} className="hidden rounded-md p-1 pointer-coarse:p-3 text-muted-foreground hover:bg-muted hover:text-foreground lg:block" aria-label="Replier">
            <ChevronsLeft className="size-4" />
          </button>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
      <nav ref={drawer ? undefined : navRef} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pt-0.5 pb-2 [scrollbar-width:thin]" aria-label="Menu principal" data-tour="menu">
        {navGroups.map((g, gi) => {
          const isActive = (href: string) => path === href || path.startsWith(href + '/');
          const hasActive = g.items.some((i) => isActive(i.href));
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
              const active = isActive(item.href);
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
      {!drawer && moreBelow && (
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

  const tabActive = (href: string) => path === href || path.startsWith(href + '/');
  const inTabs = TABS.some((t) => tabActive(t.href));

  return (
    // Hauteur = écran, la page défile dans <main> : l'en-tête et la barre latérale ne bougent jamais (iOS : pas de rebond
    // du body, pas d'en-tête emporté par un tableau trop large). À l'impression, on revient au flux normal.
    <div className="flex h-dvh overflow-hidden bg-background pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [--bottom-bar:calc(4rem+env(safe-area-inset-bottom))] md:[--bottom-bar:0px] print:block print:h-auto print:overflow-visible">
      <SupportPoller />
      <ContactDialog />
      <div className="flex min-h-0 min-w-0 flex-1 print:block">
        {/* iPad portrait : rail d'icônes ; ≥ 1024 px : barre latérale complète (repliable) */}
        <div className="no-print hidden h-full shrink-0 border-r md:block">{renderSidebar(collapsed || !wide)}</div>
        {mobileOpen && (
          <div className="fixed inset-0 z-40 md:hidden" onClick={() => setMobileOpen(false)}>
            <div className="absolute inset-0 bg-black/30" />
            <div className="absolute inset-y-0 left-0 border-r shadow-pop" onClick={(e) => e.stopPropagation()}>
              {renderSidebar(false, true)}
            </div>
          </div>
        )}
        {/* Téléphone : la zone de défilement s'arrête au-dessus de la barre d'onglets (barres « collées en bas » visibles) */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col pb-[var(--bottom-bar)] print:block print:pb-0">
          <header className="no-print relative z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-white/90 px-3 shadow-[0_10px_30px_-24px_oklch(0.36_0.12_282/0.5)] backdrop-blur-xl sm:h-16 sm:px-4 lg:px-8">
            <span className="md:hidden"><LogoMark /></span>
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
              {/* Téléphone : l'aide est dans « Plus » (place laissée à la recherche) */}
              <span data-tour="aide" className="hidden sm:inline-flex"><HelpButton className="size-10" /></span>
              
              <Button variant="outline" size="icon" className="size-10 pointer-coarse:size-11 md:hidden" onClick={() => router.push('/scanner')} aria-label="Scanner" title="Scanner">
                <ScanLine />
              </Button>
            </div>
          </header>
          <main id="app-main" ref={mainRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-5 pb-6 [scrollbar-gutter:stable] sm:pt-6 md:px-6 lg:px-8 lg:py-8 print:overflow-visible"><DemoBanner /><AnnouncementBar />{!demo && <BackupBanner />}{children}</main>
        </div>
      </div>

      {/* Téléphone : barre d'onglets en bas (pouce), « Plus » ouvre le menu complet */}
      <nav data-tour="menu-mobile" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Navigation principale">
        {TABS.map((t) => {
          const active = tabActive(t.href);
          const count = t.badge ? badges[t.badge] : 0;
          return (
            <Link key={t.href} href={t.href} aria-current={active ? 'page' : undefined} className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px]', active ? 'font-medium text-lav-800' : 'text-muted-foreground')}>
              <t.icon className={cn('size-5', active && 'text-lav-600')} />
              {t.label}
              {count > 0 && <span className="absolute top-2 left-[calc(50%+6px)] grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">{count}</span>}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMobileOpen(true)} className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[11px]', !inTabs ? 'font-medium text-lav-800' : 'text-muted-foreground')} aria-label="Plus : toutes les rubriques">
          <MenuIcon className={cn('size-5', !inTabs && 'text-lav-600')} />
          Plus
          {badges.deposits + badges.orders + help.unread > 0 && <span className="absolute top-2 left-[calc(50%+6px)] size-2 rounded-full bg-danger" />}
        </button>
      </nav>
      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </div>
  );
}
