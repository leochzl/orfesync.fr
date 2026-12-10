'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, CreditCard, Inbox, Users, Globe, Gift, Megaphone, Activity, ScrollText, Settings2, Search, LogOut, Menu as MenuIcon, ShieldCheck, ExternalLink, KeyRound, LifeBuoy,
} from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { Logo, LogoMark } from './logo';
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from './ui/overlay';
import { AddAccountDialog } from './add-account-dialog';
import { APP_URL } from '@/lib/urls';

type Badges = { requests: number; support: number; health: number };
const GROUPS: { title: string; items: { href: string; label: string; icon: typeof Users; badge?: keyof Badges }[] }[] = [
  { title: 'Pilotage', items: [{ href: '/', label: 'Tableau de bord', icon: LayoutDashboard }, { href: '/abonnements', label: 'Abonnements', icon: CreditCard }] },
  { title: 'Comptes', items: [{ href: '/demandes', label: 'Demandes d’essai', icon: Inbox, badge: 'requests' }, { href: '/ateliers', label: 'Ateliers', icon: Users }, { href: '/publications', label: 'Publications', icon: Globe }, { href: '/parrainage', label: 'Parrainage', icon: Gift }] },
  { title: 'Communication', items: [{ href: '/support', label: 'Support', icon: LifeBuoy, badge: 'support' }, { href: '/annonces', label: 'Annonces', icon: Megaphone }] },
  { title: 'Système', items: [{ href: '/etat', label: 'État du système', icon: Activity, badge: 'health' }, { href: '/journal', label: 'Journal', icon: ScrollText }, { href: '/reglages', label: 'Réglages', icon: Settings2 }] },
];

export function AdminShell({ children, email, badges, defaultTrialDays }: { children: React.ReactNode; email: string; badges: Badges; defaultTrialDays: number }) {
  const path = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [path]);
  const isActive = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));

  const sidebar = (inDrawer = false) => (
    <aside className={cn('flex h-full w-[240px] flex-col bg-background p-3', inDrawer && 'w-[min(290px,85vw)] pt-[max(0.75rem,env(safe-area-inset-top))]')}>
      <div className="-mx-3 -mt-3 mb-1 flex h-16 items-center justify-between border-b px-5">
        <Link href="/" aria-label="Tableau de bord"><Logo /></Link>
        <span className="border border-brand-200 bg-brand-50 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-brand-800">Admin</span>
      </div>
      <nav className="flex flex-1 flex-col gap-4 overflow-y-auto pt-3">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <p className="eyebrow mb-1 px-3">{g.title}</p>
            <div className="flex flex-col gap-0.5">
              {g.items.map((item) => {
                const active = isActive(item.href);
                const count = item.badge ? badges[item.badge] : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 border-l-2 border-transparent px-3 py-2 text-[14px] text-foreground/70 transition-colors hover:bg-brand-50/70 hover:text-foreground',
                      active && 'border-brand-600 bg-brand-50 font-medium text-brand-800 hover:bg-brand-50 hover:text-brand-800',
                    )}
                  >
                    <item.icon className={cn('size-[18px] shrink-0', active ? 'text-brand-600' : 'text-muted-foreground')} />
                    <span className="flex-1">{item.label}</span>
                    {count > 0 && <span className={cn('grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold text-white', item.badge === 'health' ? 'bg-warning' : 'bg-danger')}>{count}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <a href={APP_URL} target="_blank" rel="noreferrer" className="mb-2 flex items-center gap-2 px-3 py-1.5 font-mono text-[11.5px] text-muted-foreground hover:text-brand-600">
        <ExternalLink className="size-3.5" /> Ouvrir l’app
      </a>
      <div className="flex items-center gap-2.5 border bg-surface p-2 shadow-sheet">
        <span className="grid size-8 shrink-0 place-items-center border border-brand-200 bg-brand-50 text-brand-600"><ShieldCheck className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-medium">{email}</p>
          <p className="text-[11px] text-muted-foreground">Accès admin · 2FA</p>
        </div>
        <button title="Se déconnecter" aria-label="Se déconnecter" className="grid size-8 place-items-center text-muted-foreground hover:bg-muted" onClick={async () => { await authClient.signOut(); router.replace('/login'); }}>
          <LogOut className="size-4" />
        </button>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-dvh bg-background">
      <div className="sticky top-0 hidden h-dvh shrink-0 border-r lg:block">{sidebar()}</div>
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setDrawer(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div className="absolute inset-y-0 left-0 border-r shadow-pop" onClick={(e) => e.stopPropagation()}>{sidebar(true)}</div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-white/90 px-3 shadow-[0_10px_30px_-24px_oklch(0.32_0.1_20/0.5)] backdrop-blur-xl sm:px-4 lg:px-8">
          <button className="grid size-10 place-items-center border border-foreground/15 lg:hidden" onClick={() => setDrawer(true)} aria-label="Menu"><MenuIcon className="size-4" /></button>
          <span className="lg:hidden"><LogoMark /></span>
          <form action="/ateliers" className="flex h-10 min-w-0 flex-1 items-center gap-2.5 border border-foreground/15 bg-white px-3 text-sm transition-colors focus-within:border-brand-400 focus-within:shadow-[3px_3px_0_0_var(--brand-200)] hover:border-foreground/30 sm:max-w-md">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input name="q" placeholder="Rechercher un atelier (nom, e-mail)…" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" aria-label="Rechercher un atelier" />
          </form>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <AddAccountDialog defaultTrialDays={defaultTrialDays} compact />
            <Menu>
              <MenuTrigger asChild>
                <button className="hidden size-10 place-items-center border border-foreground/15 bg-surface shadow-btn hover:bg-brand-50/60 sm:grid" aria-label="Mon compte"><ShieldCheck className="size-4 text-brand-600" /></button>
              </MenuTrigger>
              <MenuContent>
                <MenuLabel>{email}</MenuLabel>
                <MenuSeparator />
                <MenuItem onSelect={() => router.push('/securite')}><KeyRound /> Mot de passe & 2FA</MenuItem>
                <MenuItem onSelect={() => router.push('/reglages')}><Settings2 /> Réglages</MenuItem>
                <MenuItem onSelect={async () => { await authClient.signOut(); router.replace('/login'); }}><LogOut /> Se déconnecter</MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
