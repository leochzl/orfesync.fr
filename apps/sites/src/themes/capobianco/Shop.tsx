import Link from 'next/link';
import type { ArchivesProps, CollectionProps, ShopProps } from '@/core/theme';
import type { NavLink } from '@/core/views';
import { SiteImg } from '@/core/components';
import { Stage } from './stage';
import { ArrowLink, Eyebrow, PageHead, Prose, ProductGrid } from './parts';

/** Colonne de gauche : catégories (liens simples, sans pastilles), collante au défilement. */
function ShopSide({ filters }: { filters: (NavLink & { active: boolean })[] }) {
  return (
    <aside className="cap-shop__side">
      {filters.length > 1 && (
        <nav aria-label="Catégories">
          <ul className="cap-side">
            {filters.map((f) => (
              <li key={f.href}><Link href={f.href} className="cap-side__link" aria-current={f.active ? 'page' : undefined}>{f.label === 'Tout' ? 'Tous' : f.label}</Link></li>
            ))}
          </ul>
        </nav>
      )}
    </aside>
  );
}

export function Shop({ title, intro, filters, products }: ShopProps) {
  return (
    <>
      <Stage />
      <section className="cap-shop cap-tone-light">
        <div className="cap-wrap">
          <h1 className="cap-shop__title">{title}</h1>
          {intro.length > 0 && <Prose blocks={intro} className="cap-shop__intro" />}
          <div className="cap-shop__grid">
            <ShopSide filters={filters} />
            <div className="cap-shop__main">
              <ProductGrid products={products} priorityCount={2} large />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function Collection({ site, collection }: CollectionProps) {
  const filters = [{ label: 'Tout', href: '/shop', active: false }, ...site.categories.map((c) => ({ label: c.label, href: c.href, active: false }))];
  return (
    <>
      <Stage />
      <section className="cap-shop cap-tone-light">
        <div className="cap-wrap">
          <Eyebrow>{collection.archived ? 'Archive' : 'Collection'}</Eyebrow>
          <h1 className="cap-shop__title">{collection.name}</h1>
          {collection.description.length > 0 && <Prose blocks={collection.description} className="cap-shop__intro" />}
          <div className="cap-shop__grid">
            <ShopSide filters={filters} />
            <div className="cap-shop__main">
              <ProductGrid products={collection.products} priorityCount={2} showPrice={!collection.archived} large />
              <div className="cap-shop__back"><ArrowLink href="/shop">Toute la boutique</ArrowLink></div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function Archives({ collections }: ArchivesProps) {
  return (
    <>
      <Stage />
      <PageHead eyebrow="Collections passées" title="Archives" lead="Les pièces des collections précédentes ne sont plus en vente. Elles restent ici, comme un carnet d’atelier." />
      {collections.map((col, i) => (
        <section key={col.slug} id={col.slug} className={`cap-section ${i % 2 ? 'cap-tone-cream' : 'cap-tone-light'} cap-archive`}>
          <div className="cap-wrap">
            <div className="cap-sectionhead">
              <div>
                <Eyebrow>Archive</Eyebrow>
                <h2 className="cap-h2">{col.name}</h2>
              </div>
            </div>
            {col.description.length > 0 && <Prose blocks={col.description} className="cap-archive__text" />}
            <ul className="cap-gallery">
              {col.products.flatMap((p) => (p.image ? [p] : [])).map((p) => (
                <li key={p.id}>
                  <Link href={p.href} className="cap-gallery__item">
                    <SiteImg image={p.image!} ratio="1/1" sizes="120px" alt={p.image!.alt ?? p.name} />
                    <span className="cap-gallery__name">{p.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
      {!collections.length && <section className="cap-section"><p className="cap-wrap cap-empty">Aucune collection archivée.</p></section>}
    </>
  );
}
