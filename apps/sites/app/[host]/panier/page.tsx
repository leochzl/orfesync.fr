import { pageContext, pageMetadata, type HostParams } from '@/core/page';

export const generateMetadata = ({ params }: { params: HostParams }) => pageMetadata(params, { title: 'Panier', path: '/panier', noindex: true });

export default async function CartPage({ params }: { params: HostParams }) {
  const { theme, site } = await pageContext(params);
  return <theme.Cart site={site} />;
}
