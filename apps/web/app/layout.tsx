import type { Metadata, Viewport } from 'next';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/seo';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { Caveat } from 'next/font/google';
import { SmoothScroll } from '@/components/motion/smooth-scroll';
import { REFERRAL_SCRIPT } from '@/referral-script';
import 'lenis/dist/lenis.css';
import './globals.css';

const caveat = Caveat({ subsets: ['latin', 'latin-ext'], weight: ['500', '700'], variable: '--font-caveat', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} — ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ['logiciel créatrice de bijoux', 'logiciel bijoutier', 'livre de police bijoutier', 'gestion atelier bijouterie', 'dépôt-vente bijoux', 'prix au cours de l’or', 'stock métaux précieux'],
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: 'business',
  formatDetection: { telephone: false, email: false, address: false },
  // Pas de canonique ici : elle serait héritée par toutes les pages. Chaque page déclare la sienne (pageMeta).
  openGraph: { type: 'website', locale: 'fr_FR', siteName: SITE_NAME, url: '/', title: `${SITE_NAME} — ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  twitter: { card: 'summary_large_image', title: `${SITE_NAME} — ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export const viewport: Viewport = { themeColor: '#8a2a35', colorScheme: 'light' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable} ${caveat.variable}`}>
      <head>
        {/* Largeur réelle (hors barre de défilement) pour aligner les lignes du fond et la grille au pixel près */}
        <script dangerouslySetInnerHTML={{ __html: "(function(){var d=document.documentElement;function s(){d.style.setProperty('--vw',d.clientWidth+'px')}s();addEventListener('resize',s);new ResizeObserver(s).observe(d)})()" }} />
        {/* Parrainage : garde ?ref= 60 jours et le transmet aux liens d'inscription (src/referral-script.ts) */}
        <script dangerouslySetInnerHTML={{ __html: REFERRAL_SCRIPT }} />
      </head>
      <body>
        <SmoothScroll />
        {children}
        {/* Mesure d'audience : dans le layout (site) (voir components/analytics.tsx). */}
      </body>
    </html>
  );
}
