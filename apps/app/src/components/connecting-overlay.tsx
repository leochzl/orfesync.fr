'use client';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Loader2 } from 'lucide-react';
import { Button } from './ui/button';

/**
 * Retour visuel immédiat quand on part vers la page de connexion d'un service (Google, Microsoft) :
 * la redirection passe par notre serveur puis par le fournisseur, ce qui peut prendre 1 à 3 s.
 */
const useConnecting = create<{ label: string | null }>(() => ({ label: null }));

export function goConnect(href: string, label: string) {
  useConnecting.setState({ label });
  location.href = href;
}

export function ConnectingOverlay() {
  const label = useConnecting((s) => s.label);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    // retour arrière depuis la page Google/Microsoft (cache de navigation) : on retire l'overlay
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) useConnecting.setState({ label: null }); };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);
  useEffect(() => {
    setSlow(false);
    if (!label) return;
    const t = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(t);
  }, [label]);
  if (!label) return null;
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[100] grid place-items-center bg-background/75 px-4 backdrop-blur-sm">
      <div className="flex max-w-sm flex-col items-center gap-3 rounded-2xl border bg-surface px-8 py-7 text-center shadow-lg">
        <Loader2 className="size-7 animate-spin text-primary-strong" />
        <p className="font-medium">Connexion à {label}…</p>
        <p className="text-[13px] text-muted-foreground">Vous allez arriver sur la page de connexion {label}.</p>
        {slow && (
          <>
            <p className="text-[13px] text-muted-foreground">C’est plus long que prévu. Vérifiez votre connexion internet.</p>
            <Button size="sm" variant="ghost" onClick={() => useConnecting.setState({ label: null })}>Annuler</Button>
          </>
        )}
      </div>
    </div>
  );
}
