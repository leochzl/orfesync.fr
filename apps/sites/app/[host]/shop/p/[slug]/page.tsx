import { notFound } from 'next/navigation';
import { excerpt } from '@orfesync/site-kit';
import { JsonLd } from '@/core/components';
import { pageContext, pageMetadata, type HostParams } from '@/core/page';

type Params = Promise<{ host: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const { catalog } = await pageContext(params as HostParams);
  const raw = catalog.catalog.products.find((p) => p.slug === slug);
  if (!raw) return pageMetadata(params as HostParams, { title: 'Page introuvable', path: `/shop/p/${slug}`, noindex: true });
  return pageMetadata(params as HostParams, {
    title: raw.name,
    description: excerpt(raw.description, 160) || [raw.material, catalog.card(raw).editionLabel].filter(Boolean).join(' · '),
    ...(raw.images[0] ? { image: raw.images[0] } : {}),
    path: `/shop/p/${slug}`,
  });
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const { theme, site, catalog } = await pageContext(params as HostParams);
  const product = catalog.detail(slug);
  if (!product) notFound();
  const abs = (u: string) => (u.startsWith('/') ? `${site.origin}${u}` : u);
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'Product', name: product.name, url: `${site.origin}${product.href}`,
        ...(product.images.length ? { image: product.images.map((i) => abs(i.url)) } : {}),
        ...(product.summary ? { description: product.summary } : {}),
        ...(product.material ? { material: product.material } : {}),
        brand: { '@type': 'Brand', name: site.name },
        offers: product.variants.map((v) => ({
          '@type': 'Offer', priceCurrency: 'EUR', price: (v.priceCents / 100).toFixed(2), url: `${site.origin}${product.href}`,
          availability: !product.archived && v.available > 0 ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
          ...(v.size ? { name: v.label } : {}),
        })),
      }} />
      <theme.Product site={site} product={product} />
    </>
  );
}
