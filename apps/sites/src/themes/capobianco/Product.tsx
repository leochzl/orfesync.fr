import Link from 'next/link';
import type { ProductProps } from '@/core/theme';
import { Eyebrow, Prose, ProductGrid } from './parts';
import { Gallery } from './gallery';
import { BuyBox } from './product-client';
import { Stage } from './stage';

export function Product({ site, product: p }: ProductProps) {
  const details = [
    p.material && { k: 'Matière', v: p.material },
    p.weightLabel && { k: 'Poids de métal', v: p.weightLabel },
    p.editionLabel && { k: 'Édition', v: p.editionLabel },
  ].filter((x): x is { k: string; v: string } => !!x);
  return (
    <>
      <Stage />
      <article className="cap-product cap-tone-light">
        <div className="cap-wrap cap-product__grid">
          <div className="cap-product__media"><Gallery images={p.images} name={p.name} /></div>
          <div className="cap-product__info">
            <nav aria-label="Fil d’Ariane" className="cap-crumbs">
              <ol>
                <li><Link href="/shop">Boutique</Link></li>
                {p.collection && <li><Link href={p.collection.href}>{p.collection.label}</Link></li>}
              </ol>
            </nav>
            {p.editionLabel && <Eyebrow>{p.editionLabel}</Eyebrow>}
            <h1 className="cap-product__title">{p.name}</h1>
            <BuyBox product={{ slug: p.slug, name: p.name }} variants={p.variants} purchasable={p.purchasable} archived={p.archived} />
            {p.description.length > 0 && <Prose blocks={p.description} className="cap-product__desc" />}
            {details.length > 0 && (
              <dl className="cap-specs">
                {details.map((d) => (
                  <div key={d.k}><dt>{d.k}</dt><dd>{d.v}</dd></div>
                ))}
              </dl>
            )}
            {site.shipping.length > 0 && (
              <details className="cap-disclosure">
                <summary>Livraison & retours</summary>
                <ul>{site.shipping.map((s) => <li key={s}>{s}</li>)}</ul>
                <p><Link href="/livraison-retours">Conditions de livraison et de retour</Link></p>
              </details>
            )}
          </div>
        </div>
      </article>
      {p.related.length > 0 && (
        <section className="cap-section cap-tone-cream">
          <div className="cap-wrap">
            <Eyebrow as="h2">{p.collection && p.relatedSameCollection ? `Dans la collection ${p.collection.label}` : 'Vous aimerez aussi'}</Eyebrow>
            <ProductGrid products={p.related} />
          </div>
        </section>
      )}
    </>
  );
}
