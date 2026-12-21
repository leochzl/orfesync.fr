'use client';
/**
 * En-tête en deux temps : un grand en-tête posé sur la photo, qui défile avec la page ; puis, une fois sorti de
 * l'écran, une barre compacte blanche qui descend du haut. Sac du panier (ouvre le panneau), menu plein écran
 * sur mobile.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useCart } from '@/core/cart';
import type { NavLink } from '@/core/views';
import { BagIcon } from './cart-flow';
import { openCart } from './cart-drawer';

interface HeaderProps { logo: ReactNode; logoDark: ReactNode; nav: NavLink[]; categories: NavLink[]; instagram?: string }

export function Header({ logo, logoDark, nav, categories, instagram }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);
  const bigRef = useRef<HTMLElement>(null);

  // Fermer à chaque navigation
  useEffect(() => setOpen(false), [pathname]);

  // Barre compacte dès que le grand en-tête est sorti de l'écran.
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > (bigRef.current?.offsetHeight ?? 120) + 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    document.documentElement.classList.add('cap-locked');
    const first = menuRef.current?.querySelector<HTMLElement>('a, button');
    first?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.documentElement.classList.remove('cap-locked');
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));
  const bar = (variant: 'big' | 'mini') => (
    <Bar variant={variant} logo={variant === 'big' ? logo : logoDark} nav={nav} isActive={isActive} {...(instagram ? { instagram } : {})} menuOpen={open} onMenu={() => setOpen((o) => !o)} />
  );

  return (
    <>
      <header ref={bigRef} className="cap-header">{bar('big')}</header>
      <div className={`cap-mini${compact && !open ? ' is-on' : ''}`} inert={!compact || open}>{bar('mini')}</div>

      <div id="cap-menu" ref={menuRef} className={`cap-menu${open ? ' is-open' : ''}`} hidden={!open}>
        <div className="cap-menu__top cap-wrap">
          <button type="button" className="cap-header__burger" aria-expanded="true" aria-controls="cap-menu" onClick={() => setOpen(false)}>
            <span className="cap-sr">Fermer le menu</span>
            <span className="cap-burger is-open" aria-hidden="true"><i /><i /></span>
          </button>
          <Link href="/" className="cap-header__logo" aria-label="Accueil">{logo}</Link>
          <span />
        </div>
        <nav aria-label="Menu" className="cap-menu__inner cap-wrap">
          <ul className="cap-menu__main">
            <li><Link href="/" className="cap-menu__link">Accueil</Link></li>
            {nav.map((l) => <li key={l.href}><Link href={l.href} className="cap-menu__link" aria-current={isActive(l.href) ? 'page' : undefined}>{l.label}</Link></li>)}
          </ul>
          {categories.length > 0 && (
            <ul className="cap-menu__sub">
              {categories.map((c) => <li key={c.href}><Link href={c.href} className="cap-navlink">{c.label}</Link></li>)}
            </ul>
          )}
          {instagram && <a href={instagram} className="cap-navlink cap-menu__insta" target="_blank" rel="noopener noreferrer">Instagram</a>}
        </nav>
      </div>
    </>
  );
}

function Bar({ variant, logo, nav, isActive, instagram, menuOpen, onMenu }: { variant: 'big' | 'mini'; logo: ReactNode; nav: NavLink[]; isActive: (href: string) => boolean; instagram?: string; menuOpen: boolean; onMenu: () => void }) {
  const { count, ready } = useCart();
  const n = ready ? count : 0;
  return (
    <div className={`cap-header__bar cap-wrap cap-header__bar--${variant}`}>
      <button type="button" className="cap-header__burger" aria-expanded={menuOpen} aria-controls="cap-menu" onClick={onMenu}>
        <span className="cap-sr">Ouvrir le menu</span>
        <span className="cap-burger" aria-hidden="true"><i /><i /></span>
      </button>
      <Link href="/" className="cap-header__logo" aria-label="Accueil">{logo}</Link>
      <nav className="cap-header__nav" aria-label={variant === 'big' ? 'Navigation principale' : 'Navigation (barre compacte)'}>
        <ul>
          {nav.map((l) => (
            <li key={l.href}><Link href={l.href} className="cap-navlink" aria-current={isActive(l.href) ? 'page' : undefined}>{l.label}</Link></li>
          ))}
          {instagram && <li><a href={instagram} className="cap-navlink" target="_blank" rel="noopener noreferrer">Instagram<span className="cap-sr"> (nouvel onglet)</span></a></li>}
        </ul>
      </nav>
      <button type="button" className="cap-header__cart" onClick={openCart} aria-haspopup="dialog">
        <span className="cap-sr">{n ? `Panier, ${n} article${n > 1 ? 's' : ''}` : 'Panier'}</span>
        <BagIcon />
        <span className={`cap-header__count${n ? ' is-on' : ''}`} aria-hidden="true">{n || ''}</span>
      </button>
    </div>
  );
}
