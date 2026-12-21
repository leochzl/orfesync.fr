import { notFound } from 'next/navigation';
import { pageContext, pageMetadata, type HostParams } from '@/core/page';

type Params = Promise<{ host: string; categorie: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { categorie } = await params;
  const { catalog } = await pageContext(params as HostParams);
  const label = catalog.categories.get(categorie);
  return pageMetadata(params as HostParams, { title: label ?? 'Boutique', path: `/shop/${categorie}`, ...(label ? {} : { noindex: true }) });
}

export default async function CategoryPage({ params }: { params: Params }) {
  const { categorie } = await params;
  const { theme, site, catalog } = await pageContext(params as HostParams);
  const label = catalog.categories.get(categorie);
  if (!label) notFound();
  return (
    <theme.Shop
      site={site}
      title={label}
      intro={[]}
      filters={[{ label: 'Tout', href: '/shop', active: false }, ...site.categories.map((c) => ({ label: c.label, href: c.href, active: c.slug === categorie }))]}
      products={catalog.forSale((p) => p.category === categorie)}
      collections={catalog.collectionsList(false)}
    />
  );
}
