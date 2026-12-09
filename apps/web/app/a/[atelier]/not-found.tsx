import Link from 'next/link';
import { LogoMark } from '@/components/logo';

/** Vitrine inconnue, retirée ou expirée. */
export default function ShowcaseNotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-6 text-center">
      <div>
        <LogoMark className="mx-auto size-12" />
        <h1 className="display mt-8 text-[40px] sm:text-[56px]">Vitrine introuvable.</h1>
        <p className="mx-auto mt-4 max-w-md text-[16.5px] text-ink/70">Cette page n’existe pas ou a été retirée par l’atelier. Vérifiez l’adresse, ou retrouvez l’atelier sur ses réseaux.</p>
        <Link href="/" className="mt-10 inline-block font-mono text-[12.5px] text-muted hover:text-garnet-600">Propulsé par OrfèSync</Link>
      </div>
    </main>
  );
}
