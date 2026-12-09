import { WifiOff } from 'lucide-react';
import { LogoMark } from '@/components/logo';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: { absolute: 'Hors-ligne · OrfèSync' } };


export default function Offline() {
  return (
    <div className="app-halo grid min-h-dvh place-items-center px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-center">
      <div>
        <LogoMark className="mx-auto size-12" />
        <WifiOff className="mx-auto mt-8 size-6 text-muted-foreground" />
        <h1 className="mt-3 text-xl font-semibold">Page non disponible hors-ligne</h1>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">Cette page n’a pas encore été mise en cache. Revenez à l’accueil : vos données, elles, sont toujours disponibles sur cet appareil.</p>
        <a href="/aujourdhui" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground">Retour à Ma journée</a>
      </div>
    </div>
  );
}
