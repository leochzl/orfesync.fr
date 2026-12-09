'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Share, X } from 'lucide-react';
import { ConnectingOverlay } from './connecting-overlay';

export function Providers({ children }: { children: React.ReactNode }) {
  // Clavier physique (iPad + Magic Keyboard) : le logiciel ne produit jamais Tab / Échap / flèches / touches F ni ⌘ / Ctrl.
  // Au premier de ces appuis, on affiche les aides clavier (cachées par défaut sur tactile).
  useEffect(() => {
    const root = document.documentElement;
    try { if (localStorage.getItem('ofs-hw-keyboard')) root.dataset.hwKeyboard = ''; } catch {}
    if ('hwKeyboard' in root.dataset) return;
    const onKey = (e: KeyboardEvent) => {
      const physical = e.metaKey || e.ctrlKey || /^(Tab|Escape|Arrow(Up|Down|Left|Right)|F\d{1,2}|Meta|Control|Alt)$/.test(e.key);
      if (!physical) return;
      root.dataset.hwKeyboard = '';
      try { localStorage.setItem('ofs-hw-keyboard', '1'); } catch {}
      window.removeEventListener('keydown', onKey, true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Service worker (production) : mode hors-ligne + mises à jour
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let reloading = false;
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'activated' && navigator.serviceWorker.controller)
            toast('Une nouvelle version d’OrfèSync est disponible', { duration: Infinity, action: { label: 'Recharger', onClick: () => { reloading = true; location.reload(); } } });
        });
      });
    });
    const id = setInterval(() => void navigator.serviceWorker.getRegistration().then((r) => r?.update()), 60 * 60 * 1000);
    return () => { clearInterval(id); void reloading; };
  }, []);

  return (
    <>
      {children}
      <InstallHint />
      <ConnectingOverlay />
    </>
  );
}

/** iPhone / iPad : Safari efface les données des sites non installés après 7 jours sans visite → on incite à installer l'app. */
function InstallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    const dismissed = localStorage.getItem('ofs-install-hint') === '1';
    setShow(ios && !standalone && !dismissed);
  }, []);
  if (!show) return null;
  return (
    <div className="fixed inset-x-3 bottom-3 z-50 rounded-2xl border bg-surface p-4 shadow-pop sm:left-auto sm:w-96">
      <button className="absolute right-3 top-3 text-muted-foreground" onClick={() => { localStorage.setItem('ofs-install-hint', '1'); setShow(false); }} aria-label="Fermer"><X className="size-4" /></button>
      <p className="pr-6 font-medium">Installez OrfèSync sur cet appareil</p>
      <p className="mt-1 text-[13px] text-muted-foreground">Indispensable sur iPad et iPhone pour que vos données restent sur l’appareil : touchez <Share className="inline size-3.5" /> puis « Sur l’écran d’accueil ».</p>
    </div>
  );
}
