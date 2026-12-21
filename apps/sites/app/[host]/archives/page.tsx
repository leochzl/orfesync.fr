import { notFound } from 'next/navigation';
import { pageContext, pageMetadata, type HostParams } from '@/core/page';

export const generateMetadata = ({ params }: { params: HostParams }) => pageMetadata(params, { title: 'Archives', path: '/archives' });

export default async function ArchivesPage({ params }: { params: HostParams }) {
  const { theme, site, catalog } = await pageContext(params);
  const collections = catalog.collectionsList(true);
  if (!collections.length) notFound();
  return <theme.Archives site={site} collections={collections} />;
}
