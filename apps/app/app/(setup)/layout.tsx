import { Logo } from '@/components/logo';
import { CircleHelp } from 'lucide-react';
import { AuthGate } from '@/components/auth-gate';
import { DataGate } from '@/components/data-gate';

export default function SetupLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <DataGate>
        <div className="app-halo flex min-h-dvh flex-col">
          <header className="pt-safe border-b bg-white/90 backdrop-blur">
            <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:h-[72px] sm:px-5">
              <Logo />
              <a href="/aide" className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><CircleHelp className="size-4" /> Besoin d’aide ?</a>
            </div>
          </header>
          <main className="flex flex-1 flex-col items-center px-4 py-6 sm:py-12">
            <div className="w-full max-w-2xl">{children}</div>
          </main>
        </div>
      </DataGate>
    </AuthGate>
  );
}
