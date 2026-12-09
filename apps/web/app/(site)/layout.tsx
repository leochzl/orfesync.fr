import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { JsonLd, siteGraph } from '@/seo';
import { Analytics } from '@/components/analytics';

/** Site vitrine : header + footer OrfèSync. Les vitrines d'ateliers (/a/…) ont leur propre mise en page. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={siteGraph()} />
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
      <Analytics />
    </>
  );
}
