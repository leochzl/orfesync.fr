'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LogoMark } from '@/components/logo';
import { AuthGate } from '@/components/auth-gate';
import { DataGate } from '@/components/data-gate';
import { useWorkshop } from '@/lib/hooks';

function Home() {
  const router = useRouter();
  const w = useWorkshop();
  useEffect(() => {
    router.replace(w.configured ? '/aujourdhui' : '/bienvenue');
  }, [w.configured, router]);
  return (
    <div className="grid min-h-dvh place-items-center app-halo">
      <LogoMark className="size-10 animate-pulse" />
    </div>
  );
}

export default function Page() {
  return (
    <AuthGate>
      <DataGate>
        <Home />
      </DataGate>
    </AuthGate>
  );
}
