import Script from 'next/script';

/**
 * Mesure d'audience Cloudflare Web Analytics : sans cookie, donc sans bandeau de consentement.
 * Chargée sur le site vitrine uniquement (layout (site)), pas sur les vitrines d'ateliers /a/….
 */
export function Analytics() {
  if (!process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN) return null;
  return <Script defer strategy="afterInteractive" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN })} />;
}
