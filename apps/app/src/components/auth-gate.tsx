'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAccount } from '@/lib/account';
import { LogoMark } from './logo';

/** Exige un compte OrfèSync (essai ou abonnement). Les données de l'atelier restent sur l'appareil et dans sa sauvegarde. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { status, check } = useAccount();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => { if (status === 'unknown') void check(); }, [status, check]);
  useEffect(() => { if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(path)}`); }, [status, router, path]);
  if (status === 'unknown' || status === 'anonymous')
    return <div className="grid min-h-dvh place-items-center app-halo"><LogoMark className="size-10 animate-pulse" /></div>;
  return <>{children}</>;
}
