'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Loader2 } from '@/components/icons';
import { Listbox, fieldBase, type Choice } from '@/components/form-controls';
import { cn } from '@/lib';
import { Turnstile } from '@/components/turnstile';

// Garder synchronisé avec SUBJECTS de app/api/contact/route.ts
const SUBJECTS: Choice[] = [
  { value: 'essai', label: 'Question avant l’essai' },
  { value: 'aide', label: 'Aide sur l’app' },
  { value: 'partenariat', label: 'Partenariat / presse' },
  { value: 'autre', label: 'Autre' },
];
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function ContactForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState('');
  const [firstName, setFirstName] = useState('');
  const doneRef = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (state !== 'done') return;
    doneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    doneRef.current?.focus({ preventScroll: true });
  }, [state]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const bad = new Set<string>();
    if (!data.firstName?.trim()) bad.add('firstName');
    if (!EMAIL.test((data.email ?? '').trim())) bad.add('email');
    if (!subject) bad.add('subject');
    if (!data.message?.trim()) bad.add('message');
    setInvalid(bad);
    if (bad.size) {
      setError(bad.size === 1 && bad.has('email') && data.email ? 'Cette adresse e-mail semble incomplète.' : 'Merci de compléter les champs en rouge.');
      setState('error');
      (form.querySelector(`#${[...bad][0]}`) as HTMLElement | null)?.focus();
      return;
    }
    setState('sending');
    try {
      const r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...data, subject }) });
      if (r.ok) { setFirstName(data.firstName!.trim()); setState('done'); return; }
      setError((await r.json().catch(() => ({}))).error ?? 'Une erreur est survenue, réessayez dans un instant.');
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.');
    }
    setAttempt((n) => n + 1);
    setState('error');
  };

  if (state === 'done') {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" aria-live="polite" className="sheet grain scroll-mt-28 p-7 outline-none sm:p-10">
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center bg-garnet-600 text-white shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.2)]"><Check className="size-6" strokeWidth={2} /></span>
          <p className="font-mono text-[11.5px] tracking-wide text-garnet-600 uppercase">Message envoyé</p>
        </div>
        <h2 className="mt-6 text-[28px] leading-tight font-medium tracking-tight sm:text-[32px]">Merci {firstName}, c’est bien reçu !</h2>
        <p className="mt-3 text-[15.5px] leading-relaxed text-ink/70">Nous vous répondons <strong className="font-medium text-ink">rapidement</strong>, directement par e-mail.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/fonctionnalites" className="inline-flex h-11 items-center gap-2 border border-garnet-800/40 bg-garnet-600 px-4 font-mono text-[13px] text-white hover:bg-garnet-800">Voir les fonctionnalités <ArrowRight className="size-4" /></Link>
          <Link href="/aide" className="inline-flex h-11 items-center gap-2 border border-ink/15 bg-white px-4 font-mono text-[13px] text-ink hover:border-ink/30">Lire l’aide</Link>
        </div>
      </div>
    );
  }

  const fix = (k: string) => invalid.has(k) && setInvalid((x) => { const n = new Set(x); n.delete(k); return n; });
  const field = cn(fieldBase, 'h-12 px-4 placeholder:text-ink/45');
  const inv = (k: string) => ({ 'aria-invalid': invalid.has(k) || undefined });

  return (
    <form onSubmit={submit} noValidate className="sheet grain relative grid gap-4 p-7 sm:grid-cols-2 sm:p-10">
      <p className="hand -mt-1 text-[24px] text-muted sm:col-span-2">votre message</p>
      <input id="firstName" name="firstName" placeholder="Prénom" aria-label="Prénom" className={field} autoComplete="given-name" onInput={() => fix('firstName')} {...inv('firstName')} />
      <input id="lastName" name="lastName" placeholder="Nom (facultatif)" aria-label="Nom" className={field} autoComplete="family-name" />
      <input id="email" name="email" type="email" inputMode="email" placeholder="E-mail" aria-label="E-mail" className={`${field} sm:col-span-2`} autoComplete="email" onInput={() => fix('email')} {...inv('email')} />
      <div className="sm:col-span-2">
        <Listbox id="subject" options={SUBJECTS} value={subject} onChange={(v) => { setSubject(v); fix('subject'); }} placeholder="Sujet de votre message" ariaLabel="Sujet" invalid={invalid.has('subject')} />
      </div>
      <textarea id="message" name="message" placeholder="Votre message" aria-label="Votre message" rows={6} maxLength={5000} onInput={() => fix('message')} {...inv('message')} className={cn(fieldBase, 'resize-y px-4 py-3 placeholder:text-ink/45 sm:col-span-2')} />
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <Turnstile resetKey={attempt} className="sm:col-span-2 empty:hidden" />
      {state === 'error' && <p role="alert" className="text-[14px] text-rose-600 sm:col-span-2">{error}</p>}
      <button disabled={state === 'sending'} className="flex h-12 items-center justify-center gap-2 border border-garnet-800/40 bg-garnet-600 font-mono text-[13px] text-white shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.15)] transition-colors hover:bg-garnet-800 disabled:opacity-60 sm:col-span-2">
        {state === 'sending' && <Loader2 className="size-4 animate-spin" />} Envoyer mon message
      </button>
      <p className="text-[12.5px] text-muted sm:col-span-2"><strong className="font-medium text-ink/80">N’indiquez aucune donnée sensible</strong> (pièce d’identité, coordonnées bancaires…). Vos coordonnées servent uniquement à vous répondre.</p>
    </form>
  );
}
