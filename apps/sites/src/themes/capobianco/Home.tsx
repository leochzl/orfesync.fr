import Link from 'next/link';
import type { HomeProps } from '@/core/theme';
import { SiteImg } from '@/core/components';
import { Stage } from './stage';
import { ArrowLink, Eyebrow, InstagramIcon, Logo, Prose, ProductGrid, ROMAN, instagramHandle } from './parts';

export function Home({ site, intro, featured }: HomeProps) {
  const c = site.content;
  const hero = c.home.hero;
  const images = hero.images;
  const aboutImage = c.about.images[0] ?? images[1] ?? images[0];
  const shopImage = featured.products.find((p) => p.image)?.image ?? images[0];
  const handle = instagramHandle(c.social.instagram);
  const hasLogo = !!(c.brand.logoOnDark ?? c.brand.logo);
  // Titre = nom de l'atelier : le logo suffit (pas de nom répété deux fois).
  const norm = (x: string | undefined) => (x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^atelier\s+/i, '').trim().toLowerCase();
  const titleIsName = !hero.title || norm(hero.title) === norm(c.brand.name);

  return (
    <>
      {/* Héros : la photo de fond du layout, en plein écran */}
      <Stage size="full" label="Présentation">
        <div className="cap-hero__content cap-wrap">
          {hero.lettering && <h1 className="cap-hero__lettering"><SiteImg image={hero.lettering} eager sizes="(min-width: 700px) 40rem, 90vw" alt={hero.lettering.alt ?? hero.subtitle ?? c.brand.name} /></h1>}
          {!hero.lettering && hasLogo && <div className="cap-hero__logo">{titleIsName ? <h1 className="cap-hero__logo-title"><Logo brand={c.brand} size="lg" /></h1> : <Logo brand={c.brand} size="lg" />}</div>}
          {!hero.lettering && !titleIsName && hero.title && <h1 className="cap-hero__title">{hero.title}</h1>}
          {!hero.lettering && !hasLogo && titleIsName && <h1 className="cap-hero__title">{hero.title}</h1>}
          {!hero.lettering && !hero.title && !hasLogo && <h1 className="cap-sr">{c.brand.name}</h1>}
          {!hero.lettering && hero.subtitle && <p className="cap-hero__subtitle">{hero.subtitle}</p>}
          <ArrowLink href={hero.cta?.href ?? '/shop'} light>{hero.cta?.label ?? 'Découvrir la boutique'}</ArrowLink>
        </div>
      </Stage>

      {/* Récit */}
      {c.home.intro && (
        <section className="cap-section cap-tone-cream cap-intro">
          <div className="cap-wrap cap-intro__grid">
            <div className="cap-intro__text">
              {c.home.intro.title && <h2 className="cap-h2">{c.home.intro.title}</h2>}
              <Prose blocks={intro} dropCap />
            </div>
            {c.home.intro.image && (
              <figure className="cap-intro__figure">
                <SiteImg image={c.home.intro.image} ratio="4/5" sizes="(min-width: 900px) 40vw, 100vw" />
              </figure>
            )}
          </div>
        </section>
      )}

      {/* Engagements */}
      {!!c.home.values?.length && (
        <section className="cap-section cap-tone-dark cap-values" aria-label="Engagements">
          <ul className="cap-wrap cap-values__list">
            {c.home.values.map((v, i) => (
              <li key={v.title} className="cap-values__item">
                <span className="cap-values__num" aria-hidden="true">{ROMAN[i]}</span>
                <h3 className="cap-values__title">{v.title}</h3>
                {v.text && <p className="cap-values__text">{v.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Mise en avant */}
      {featured.products.length > 0 && (
        <section className="cap-section cap-tone-light">
          <div className="cap-wrap">
            <div className="cap-sectionhead">
              <div>
                <Eyebrow>{featured.collection ? 'Collection' : 'Nouveautés'}</Eyebrow>
                <h2 className="cap-h2">{featured.title}</h2>
                {featured.collection?.summary && <p className="cap-sectionhead__lead">{featured.collection.summary}</p>}
              </div>
              <ArrowLink href={featured.href}>Tout voir</ArrowLink>
            </div>
            <ProductGrid products={featured.products.slice(0, 8)} />
          </div>
        </section>
      )}

      {/* Citation */}
      {c.home.quote?.lettering && (
        <section className="cap-section cap-tone-dark cap-quote cap-quote--lettering" aria-label="Citation">
          {c.home.quote.image && <div className="cap-quote__bg" aria-hidden="true"><SiteImg image={c.home.quote.image} sizes="100vw" alt="" /></div>}
          <figure className="cap-wrap cap-quote__fig">
            <blockquote className="cap-quote__lettering"><SiteImg image={c.home.quote.lettering} sizes="(min-width: 800px) 44rem, 90vw" alt={c.home.quote.text} /></blockquote>
            {c.home.quote.author && <figcaption className="cap-eyebrow">{c.home.quote.author}</figcaption>}
          </figure>
        </section>
      )}
      {c.home.quote && !c.home.quote.lettering && (
        <section className="cap-section cap-tone-dark cap-quote">
          <figure className="cap-wrap cap-quote__fig">
            <blockquote><p>{c.home.quote.text}</p></blockquote>
            {c.home.quote.author && <figcaption className="cap-eyebrow">{c.home.quote.author}</figcaption>}
          </figure>
        </section>
      )}

      {/* Catégories : respiration sans image entre la citation et les deux portes */}
      {site.categories.length > 0 && (
        <section className="cap-section cap-tone-cream cap-cats" aria-labelledby="cap-cats-title">
          <div className="cap-wrap">
            <h2 id="cap-cats-title" className="cap-eyebrow">La boutique</h2>
            <ul className="cap-cats__list">
              {site.categories.map((cat) => <li key={cat.href}><Link href={cat.href} className="cap-cats__link">{cat.label}</Link></li>)}
              <li><Link href="/shop" className="cap-cats__link cap-cats__link--all">Tout voir</Link></li>
            </ul>
          </div>
        </section>
      )}

      {/* Deux portes : boutique, atelier */}
      <section className="cap-doors" aria-label="Aller plus loin">
        <Link href="/shop" className="cap-door">
          {shopImage && <SiteImg image={shopImage} className="cap-door__img" sizes="(min-width: 800px) 50vw, 100vw" alt="" />}
          <span className="cap-door__label"><span className="cap-eyebrow">La boutique</span><span className="cap-door__title">Les pièces disponibles</span></span>
        </Link>
        <Link href="/a-propos" className="cap-door">
          {aboutImage && <SiteImg image={aboutImage} className="cap-door__img" sizes="(min-width: 800px) 50vw, 100vw" alt="" />}
          <span className="cap-door__label"><span className="cap-eyebrow">{c.about.title}</span><span className="cap-door__title">L’histoire de l’atelier</span></span>
        </Link>
      </section>

      {c.social.instagram && (
        <section className="cap-section cap-tone-light cap-insta">
          <a href={c.social.instagram} target="_blank" rel="noopener noreferrer" className="cap-insta__link">
            <InstagramIcon />
            <span className="cap-eyebrow">Suivre l’atelier</span>
            <span className="cap-insta__handle">{handle ?? 'Instagram'}</span>
          </a>
        </section>
      )}
    </>
  );
}
