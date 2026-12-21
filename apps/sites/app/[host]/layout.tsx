/**
 * Mise en page racine de tous les sites : le premier segment est le nom d'hôte (réécrit par le middleware).
 * Site absent : page nue (la page lève le 404). Site pas encore en ligne ou en pause : page d'état du thème.
 */
import '../globals.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { CartProvider } from '@/core/cart';
import { accentCss, customFontCss } from '@/core/components';
import { maybePageContext, pageMetadata, type HostParams } from '@/core/page';

export async function generateMetadata({ params }: { params: HostParams }): Promise<Metadata> {
  const meta = await pageMetadata(params, { path: '/' });
  const { host } = await params;
  const pc = await maybePageContext(host);
  const brand = pc?.site.content.brand;
  const icon = brand?.favicon ?? brand?.mark ?? brand?.logo;
  return { ...meta, ...(icon ? { icons: { icon: icon.url, apple: icon.url } } : {}) };
}

export const viewport: Viewport = { themeColor: '#0b0b0a', width: 'device-width', initialScale: 1 };

export default async function SiteLayout({ children, params }: { children: ReactNode; params: HostParams }) {
  const { host } = await params;
  const pc = await maybePageContext(host);
  if (!pc) {
    return (
      <html lang="fr">
        <body>{children}</body>
      </html>
    );
  }
  const { theme, site, ctx } = pc;
  const T = theme;
  const css = customFontCss(site.content.brand.fonts) + accentCss(site.content.brand.accent);
  return (
    <html lang="fr" className={theme.htmlClassName} data-theme={theme.id}>
      {css ? <head><style dangerouslySetInnerHTML={{ __html: css }} /></head> : null}
      <body>
        {ctx.gate === 'open' ? (
          <CartProvider storageKey={site.cartKey}>
            <T.Layout site={site}>{children}</T.Layout>
          </CartProvider>
        ) : (
          <T.Status site={site} kind={ctx.gate} standalone />
        )}
      </body>
    </html>
  );
}
