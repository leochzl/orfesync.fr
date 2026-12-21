import { legalMetadata, LegalRoute } from '@/core/legal-page';
import type { HostParams } from '@/core/page';

export const generateMetadata = ({ params }: { params: HostParams }) => legalMetadata(params, 'livraison-retours');

export default function Page({ params }: { params: HostParams }) {
  return <LegalRoute params={params} slug="livraison-retours" />;
}
