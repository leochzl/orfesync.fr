import { pageContext, pageMetadata, type HostParams } from '@/core/page';

export const generateMetadata = ({ params }: { params: HostParams }) => pageMetadata(params, { title: 'Boutique', path: '/shop' });

export default async function ShopPage({ params }: { params: HostParams }) {
  const { theme, site, catalog } = await pageContext(params);
  return (
    <theme.Shop
      site={site}
      title="Boutique"
      intro={[]}
      filters={[{ label: 'Tout', href: '/shop', active: true }, ...site.categories.map((c) => ({ label: c.label, href: c.href, active: false }))]}
      products={catalog.forSale()}
      collections={catalog.collectionsList(false)}
    />
  );
}
