import { LogoMark } from '@/components/logo';

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? 'https://orfesync.fr';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <main className="relative isolate flex flex-1 flex-col items-center justify-center px-4 pb-8 pt-[max(2rem,env(safe-area-inset-top))] sm:py-16">
        <a href={WEB_URL} aria-label="OrfèSync, retour au site" className="auth-in flex flex-col items-center gap-3">
          <LogoMark className="size-14" />
          <span className="text-[22px] font-semibold tracking-[-0.03em]">
            Orfè<span className="text-lav-600">Sync</span>
          </span>
        </a>
        <div className="auth-in mt-7 w-full max-w-[400px] [animation-delay:80ms] sm:mt-10">{children}</div>
      </main>

      <footer className="relative flex flex-col items-center gap-2 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] text-center text-xs text-muted-foreground">
        <p className="max-w-sm">Votre compte sert à votre abonnement et à la synchro de vos appareils. L’app fonctionne aussi hors connexion.</p>
        <a href={WEB_URL} className="inline-flex min-h-10 items-center font-mono text-[11.5px] tracking-tight text-foreground/60 transition-colors hover:text-lav-600">← Retour au site</a>
      </footer>
    </div>
  );
}
