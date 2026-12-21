import { richBlocks } from '@/core/text';
import { maybePageContext, pageContext, pageMetadata, type HostParams } from '@/core/page';

export async function generateMetadata({ params }: { params: HostParams }) {
  const pc = await maybePageContext((await params).host);
  return pageMetadata(params, { title: pc?.site.content.contact.title ?? 'Contact', path: '/contact' });
}

export default async function ContactPage({ params }: { params: HostParams }) {
  const { theme, site } = await pageContext(params);
  const c = site.content.contact;
  return <theme.Contact site={site} title={c.title} blocks={richBlocks(c.text)} />;
}
