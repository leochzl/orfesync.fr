import { richBlocks } from '@/core/text';
import { excerpt } from '@orfesync/site-kit';
import { pageContext, pageMetadata, type HostParams } from '@/core/page';
import { maybePageContext } from '@/core/page';

export async function generateMetadata({ params }: { params: HostParams }) {
  const pc = await maybePageContext((await params).host);
  const a = pc?.site.content.about;
  return pageMetadata(params, { title: a?.title ?? 'À propos', path: '/a-propos', type: 'article', ...(a ? { description: a.lead ?? excerpt(a.text, 160) } : {}), ...(a?.images[0] ? { image: a.images[0] } : {}) });
}

export default async function AboutPage({ params }: { params: HostParams }) {
  const { theme, site } = await pageContext(params);
  const a = site.content.about;
  return <theme.About site={site} title={a.title} blocks={richBlocks(a.text)} {...(a.lead ? { lead: a.lead } : {})} />;
}
