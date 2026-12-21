import Link from 'next/link';
import { POWERED_BY, type LayoutProps } from '@/core/theme';
import { SiteImg } from '@/core/components';
import { Header } from './header';
import { CartDrawer } from './cart-drawer';
import { PageTransition } from './transition';
import { Backdrop, InstagramIcon, Logo, instagramHandle } from './parts';

export function Layout({ site, children }: LayoutProps) {
  const c = site.content;
  const insta = c.social.instagram;
  const others = [
    c.social.facebook && { label: 'Facebook', href: c.social.facebook },
    c.social.tiktok && { label: 'TikTok', href: c.social.tiktok },
    c.social.pinterest && { label: 'Pinterest', href: c.social.pinterest },
  ].filter((x): x is { label: string; href: string } => !!x);
  // Photo de fond commune à toutes les pages : la première du héros de l'accueil.
  const backdrop = c.home.hero.images[0];
  return (
    <>
      <a href="#contenu" className="cap-skip">Aller au contenu</a>
      <Backdrop image={backdrop} eager />
      {c.announcement && <div className="cap-announce"><p className="cap-wrap">{c.announcement}</p></div>}
      <Header logo={<Logo brand={c.brand} size="sm" />} logoDark={<Logo brand={c.brand} size="sm" onLight />} nav={site.nav} categories={site.categories} {...(insta ? { instagram: insta } : {})} />
      <main id="contenu" tabIndex={-1} className="cap-main">{children}</main>
      <footer className="cap-footer">
        <div className="cap-wrap cap-footer__head">
          <Link href="/" className="cap-footer__logo" aria-label={`${c.brand.name}, accueil`}>
            {c.brand.logoOnDark ?? c.brand.logo ? <Logo brand={c.brand} size="lg" /> : <span className="cap-wordmark cap-wordmark--lg">{c.brand.name}</span>}
          </Link>
          {c.brand.tagline && <p className="cap-footer__tagline">{c.brand.tagline}</p>}
        </div>

        <div className="cap-wrap cap-footer__grid">
          <div className="cap-footer__col">
            <h2 className="cap-footer__title">L’atelier</h2>
            <ul className="cap-footer__list">
              {c.contact.address && <li className="cap-footer__text">{c.contact.address}</li>}
              {c.contact.email && <li><a href={`mailto:${c.contact.email}`} className="cap-footer__link">{c.contact.email}</a></li>}
              {c.contact.phone && <li><a href={`tel:${c.contact.phone.replace(/[^\d+]/g, '')}`} className="cap-footer__link">{c.contact.phone}</a></li>}
              <li><Link href="/contact" className="cap-footer__link">Écrire à l’atelier</Link></li>
            </ul>
          </div>
          <nav className="cap-footer__col" aria-label="Pied de page">
            <h2 className="cap-footer__title">Explorer</h2>
            <ul className="cap-footer__list">
              {site.footerLinks.map((l) => <li key={l.href}><Link href={l.href} className="cap-footer__link">{l.label}</Link></li>)}
              {site.hasArchives && <li><Link href="/archives" className="cap-footer__link">Collections passées</Link></li>}
            </ul>
          </nav>
          <nav className="cap-footer__col" aria-label="Informations légales">
            <h2 className="cap-footer__title">Informations</h2>
            <ul className="cap-footer__list">
              {site.legalLinks.map((l) => <li key={l.href}><Link href={l.href} className="cap-footer__link">{l.label}</Link></li>)}
            </ul>
          </nav>
          {(insta || others.length > 0) && (
            <div className="cap-footer__col">
              <h2 className="cap-footer__title">Suivre</h2>
              <ul className="cap-footer__list">
                {insta && (
                  <li>
                    <a href={insta} target="_blank" rel="noopener noreferrer" className="cap-footer__insta">
                      <InstagramIcon />
                      <span>{instagramHandle(insta) ?? 'Instagram'}</span>
                    </a>
                  </li>
                )}
                {others.map((o) => <li key={o.href}><a href={o.href} target="_blank" rel="noopener noreferrer" className="cap-footer__link">{o.label}</a></li>)}
              </ul>
            </div>
          )}
        </div>

        <div className="cap-wrap cap-footer__base">
          <p>© {new Date().getFullYear()} {c.brand.name}{c.footer?.text ? <span className="cap-footer__note"> · {c.footer.text}</span> : null}</p>
          <p className="cap-footer__credits">
            {c.footer?.credits?.map((k) => (
              <span key={k.name}>{k.label} par {k.href ? <a href={k.href} target="_blank" rel="noopener noreferrer">{k.name}</a> : k.name}</span>
            ))}
            <span>Propulsé par <a href={POWERED_BY.href} target="_blank" rel="noopener">{POWERED_BY.name}</a></span>
          </p>
        </div>
      </footer>
      <PageTransition mark={c.brand.mark ? <SiteImg image={c.brand.mark} className="cap-transit__mark" sizes="80px" alt="" /> : <span className="cap-transit__letter">{c.brand.name.replace(/^atelier\s+/i, '').charAt(0)}</span>} />
      <CartDrawer site={{ countries: site.countries, canSell: site.canSell }} />
      {site.preview && site.status !== 'live' && (
        <p className="cap-preview" role="status">{site.status === 'paused' ? 'Aperçu — boutique hors ligne' : 'Aperçu — site pas encore en ligne'}</p>
      )}
    </>
  );
}
