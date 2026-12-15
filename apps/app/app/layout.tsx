import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { Toaster } from 'sonner';
import { Providers } from '@/components/providers';
import { ConfirmHost } from '@/components/ui/confirm';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'OrfèSync', template: '%s · OrfèSync' },
  description: 'L’atelier du créateur de bijoux : matière, fabrication, confiés, ventes, registres et compta.',
  applicationName: 'OrfèSync',
  appleWebApp: { capable: true, title: 'OrfèSync', statusBarStyle: 'default' },
  // iOS : pas de liens « téléphone » automatiques sur les références, poids et prix
  formatDetection: { telephone: false, date: false, address: false, email: false },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  themeColor: '#ffffff',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
        <ConfirmHost />
        <Toaster position="bottom-right" richColors closeButton mobileOffset={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom))", left: "calc(4.25rem + env(safe-area-inset-left))", right: 12 }} />
      </body>
    </html>
  );
}
