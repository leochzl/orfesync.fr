import { notFound, permanentRedirect } from 'next/navigation';
import { pageContext, pageMetadata, type HostParams } from '@/core/page';

type Params = Promise<{ host: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const { catalog } = await pageContext(params as HostParams);
  const col = catalog.collection(slug);
  return pageMetadata(params as HostParams, { title: col?.name ?? 'Page introuvable', path: `/collections/${slug}`, ...(col?.summary ? { description: col.summary } : {}), ...(col?.image ? { image: col.image } : {}), ...(col ? {} : { noindex: true }) });
}

export default async function CollectionPage({ params }: { params: Params }) {
  const { slug } = await params;
  const { theme, site, catalog } = await pageContext(params as HostParams);
  const collection = catalog.collection(slug);
  if (!collection) notFound();
  if (collection.archived) permanentRedirect(`/archives#${collection.slug}`);
  return <theme.Collection site={site} collection={collection} />;
}
