'use client';
import { useState } from 'react';
import { Check, Loader2 } from '@/components/icons';
import { fieldBase } from '@/components/form-controls';
import { Turnstile } from '@/components/turnstile';
import { APP_URL, cn } from '@/lib';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * « Demande de sur-mesure » d'une vitrine : envoyée à l'API de l'app, qui la transmet par e-mail à l'atelier.
 * Corps : { slug, name, email, message } + jeton Turnstile.
 */
export function ShowcaseRequest({ slug }: { slug: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const name = (data.name ?? '').trim(), email = (data.email ?? '').trim(), message = (data.message ?? '').trim();
    if (!name || !EMAIL.test(email) || !message) { setError('Merci d’indiquer votre nom, un e-mail valide et votre message.'); setState('error'); return; }
    setState('sending');
    try {
      const r = await fetch(`${APP_URL}/api/portal/showcase-request`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ slug, name: name.slice(0, 120), email: email.slice(0, 200), message: message.slice(0, 4000), website: data.website ?? '', 'cf-turnstile-response': data['cf-turnstile-response'] ?? '' }),
      });
      if (r.ok) { setState('done'); return; }
      setError((await r.json().catch(() => ({}))).error ?? 'Une erreur est survenue, réessayez dans un instant.');
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.');
    }
    setAttempt((n) => n + 1);
    setState('error');
  };

  if (state === 'done') {
    return (
      <p role="status" className="flex items-center gap-3 text-[16px]">
        <span className="grid size-9 shrink-0 place-items-center bg-garnet-600 text-white"><Check className="size-5" strokeWidth={2} /></span>
        Merci, votre demande est envoyée. Vous recevrez une réponse par e-mail.
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-[14px]">Votre nom<input name="name" autoComplete="name" required maxLength={120} className={cn(fieldBase, 'h-12 px-4')} /></label>
        <label className="grid gap-1.5 text-[14px]">Votre e-mail<input name="email" type="email" autoComplete="email" required maxLength={200} className={cn(fieldBase, 'h-12 px-4')} /></label>
      </div>
      <label className="grid gap-1.5 text-[14px]">Votre projet<textarea name="message" required rows={5} maxLength={4000} placeholder="Type de bijou, métal, taille, budget, délai…" className={cn(fieldBase, 'resize-y px-4 py-3 placeholder:text-ink/45')} /></label>
      {/* pot de miel anti-robots */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <Turnstile resetKey={attempt} />
      {state === 'error' && <p role="alert" className="text-[14px] text-garnet-600">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-[12.5px] text-muted">Vos coordonnées sont transmises à l’atelier pour vous répondre.</p>
        <button type="submit" disabled={state === 'sending'} className="inline-flex h-11 items-center gap-2 border border-garnet-800/40 bg-garnet-600 px-5 font-mono text-[13px] text-white hover:bg-garnet-800 disabled:opacity-60">
          {state === 'sending' && <Loader2 className="size-4 animate-spin" />}Envoyer la demande
        </button>
      </div>
    </form>
  );
}
