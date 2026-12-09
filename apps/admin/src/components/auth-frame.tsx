import { LogoMark } from './logo';

/** Cadre des écrans de connexion (même mise en page que l'app : logo au trait, titre display, carte). */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-background">
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12 sm:py-16">
        <div className="flex flex-col items-center gap-3">
          <LogoMark className="size-14" />
          <span className="flex items-center gap-2 text-[22px] font-semibold tracking-[-0.03em]">
            <span>Orfè<span className="text-brand-600">Sync</span></span>
            <span className="border border-brand-200 bg-brand-50 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-brand-800">Admin</span>
          </span>
        </div>
        <div className="mt-8 w-full max-w-[420px]">{children}</div>
      </main>
      <footer className="px-4 pb-8 text-center text-xs text-muted-foreground">Accès réservé à l’équipe OrfèSync. Toutes les actions sont journalisées.</footer>
    </div>
  );
}
