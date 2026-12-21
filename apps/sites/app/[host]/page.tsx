import { richBlocks } from '@/core/text';
import { JsonLd } from '@/core/components';
import { pageContext, pageMetadata, type HostParams } from '@/core/page';

export const generateMetadata = ({ params }: { params: HostParams }) => pageMetadata(params, { path: '/' });

export default async function HomePage({ params }: { params: HostParams }) {
  const { theme, site, catalog } = await pageContext(params);
  const c = site.content;
  const wanted = c.home.featured?.collection;
  const col = wanted ? catalog.collection(wanted) : null;
  const featured = col && !col.archived && col.products.length
    ? { title: c.home.featured?.title ?? col.name, href: col.href, products: col.products.filter((p) => !p.soldOut).concat(col.products.filter((p) => p.soldOut)), collection: col }
    : { title: c.home.featured?.title ?? 'Nouveautés', href: '/shop', products: catalog.newest(8) };
  const sameAs = Object.values(c.social).filter(Boolean);
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'JewelryStore', name: c.brand.name, url: site.origin, ...(c.brand.logo ? { logo: c.brand.logo.url } : {}), ...(sameAs.length ? { sameAs } : {}), ...(c.contact.email ? { email: c.contact.email } : {}) }} />
      <theme.Home site={site} intro={richBlocks(c.home.intro?.text)} featured={featured} collections={catalog.collectionsList(false)} />
    </>
  );
}
