'use client';
import { useEffect, useRef } from 'react';

/*
 * Anti-spam Cloudflare Turnstile (mode « managed », apparence « interaction-only ») :
 * invisible pour la plupart des visiteurs, une case à cocher n'apparaît qu'en cas de doute.
 * Le jeton est ajouté au formulaire dans un champ caché `cf-turnstile-response`, vérifié côté serveur.
 * Clé de site : NEXT_PUBLIC_TURNSTILE_SITE_KEY (widget OrfèSync, à créer avant la mise en ligne).
 * Sans clé, le composant n'affiche rien (dev) ; le serveur, sans clé secrète, laisse passer.
 */
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type TurnstileApi = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
declare global { interface Window { turnstile?: TurnstileApi } }

let loading: Promise<void> | null = null;
function load() {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error('turnstile')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** `resetKey` : à incrémenter après chaque envoi (un jeton ne sert qu'une fois). */
export function Turnstile({ resetKey = 0, className }: { resetKey?: number; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY) return;
    let gone = false;
    load().then(() => {
      if (gone || !el.current || !window.turnstile) return;
      id.current = window.turnstile.render(el.current, { sitekey: SITE_KEY, appearance: 'interaction-only', language: 'fr', 'refresh-expired': 'auto' });
    }).catch(() => {});
    return () => { gone = true; if (id.current) window.turnstile?.remove(id.current); id.current = null; };
  }, []);

  useEffect(() => { if (resetKey && id.current) window.turnstile?.reset(id.current); }, [resetKey]);

  if (!SITE_KEY) return null;
  return <div ref={el} className={className} />;
}
