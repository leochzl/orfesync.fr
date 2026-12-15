'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Loader2 } from '@/components/icons';
import { ChoiceTiles, FieldLabel, Listbox, fieldBase } from '@/components/form-controls';
import { NEEDS, OFFERS, PLATFORMS, TIMINGS } from '@/site-quote';
import { Turnstile } from '@/components/turnstile';
import { SIGNUP_URL, cn } from '@/lib';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Cases à cocher multiples (vraies cases : clavier natif). */
function NeedTiles({ value, onChange, invalid }: { value: string[]; onChange: (v: string[]) => void; invalid?: boolean }) {
  return (
    <div role="group" aria-labelledby="needs-label" className="grid grid-cols-2 gap-2">
      {NEEDS.map((o) => {
        const on = value.includes(o.value);
        return (
          <label key={o.value} className={cn(
            'flex cursor-pointer items-center gap-3 border bg-white px-3.5 py-3 transition-[border-color,box-shadow,background-color] has-[:focus-visible]:shadow-[3px_3px_0_0_var(--garnet-200)]',
            on ? 'border-garnet-600 bg-garnet-50 shadow-[3px_3px_0_0_var(--garnet-200)]' : invalid ? 'border-rose-400' : 'border-ink/15 hover:border-ink/30',
          )}>
            <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])} className="sr-only" />
            <span aria-hidden className={cn('grid size-4 shrink-0 place-items-center border transition-colors', on ? 'border-garnet-600 bg-garnet-600 text-white' : 'border-ink/25 bg-white')}>{on && <Check className="size-3" strokeWidth={2.5} />}</span>
            <span className={cn('text-[14.5px] leading-tight font-medium', on ? 'text-garnet-800' : 'text-ink')}>{o.label}</span>
          </label>
        );
      })}
    </div>
  );
}

export function SiteQuoteForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [platform, setPlatform] = useState('');
  const [needs, setNeeds] = useState<string[]>([]);
  const [offer, setOffer] = useState('');
  const [timing, setTiming] = useState('');
  const [firstName, setFirstName] = useState('');
  const [attempt, setAttempt] = useState(0);
  const doneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state !== 'done') return;
    doneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    doneRef.current?.focus({ preventScroll: true });
  }, [state]);

  const fix = (k: string) => invalid.has(k) && setInvalid((x) => { const n = new Set(x); n.delete(k); return n; });

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const bad = new Set<string>();
    if (!data.firstName?.trim()) bad.add('firstName');
    if (!EMAIL.test((data.email ?? '').trim())) bad.add('email');
    if (!data.atelier?.trim()) bad.add('atelier');
    if (!needs.length) bad.add('needs');
    setInvalid(bad);
    if (bad.size) {
      setError(bad.size === 1 && bad.has('needs') ? 'Cochez au moins un besoin.' : bad.size === 1 && bad.has('email') && data.email ? 'Cette adresse e-mail semble incomplète.' : 'Merci de compléter les champs en rouge.');
      setState('error');
      (form.querySelector(`#${[...bad][0]}`) as HTMLElement | null)?.focus();
      return;
    }
    setState('sending');
    try {
      const r = await fetch('/api/devis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...data, platform, needs, offer, timing }) });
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
          <p className="font-mono text-[11.5px] tracking-wide text-garnet-600 uppercase">Demande envoyée</p>
        </div>
        <h3 className="mt-6 text-[28px] leading-tight font-medium tracking-tight sm:text-[32px]">Merci {firstName}, votre demande est bien partie !</h3>
        <p className="mt-3 text-[15.5px] leading-relaxed text-ink/70">Nous lisons votre projet et revenons vers vous par e-mail pour fixer un premier échange.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/fonctionnalites" className="inline-flex h-11 items-center gap-2 border border-garnet-800/40 bg-garnet-600 px-4 font-mono text-[13px] text-white hover:bg-garnet-800">Voir les fonctionnalités <ArrowRight className="size-4" /></Link>
          <a href={SIGNUP_URL} className="inline-flex h-11 items-center gap-2 border border-ink/15 bg-white px-4 font-mono text-[13px] text-ink hover:border-ink/30">Essayer OrfèSync</a>
        </div>
      </div>
    );
  }

  const field = cn(fieldBase, 'h-12 px-4 placeholder:text-ink/45');
  const inv = (k: string) => ({ 'aria-invalid': invalid.has(k) || undefined });

  return (
    <form onSubmit={submit} noValidate className="sheet grain relative grid gap-5 p-7 sm:grid-cols-2 sm:p-10">
      <p className="hand -mt-1 text-[24px] text-muted sm:col-span-2">votre projet</p>
      <div><FieldLabel htmlFor="firstName">Prénom</FieldLabel><input id="firstName" name="firstName" maxLength={80} className={field} autoComplete="given-name" onInput={() => fix('firstName')} {...inv('firstName')} /></div>
      <div><FieldLabel htmlFor="lastName" optional>Nom</FieldLabel><input id="lastName" name="lastName" maxLength={80} className={field} autoComplete="family-name" /></div>
      <div><FieldLabel htmlFor="email">E-mail</FieldLabel><input id="email" name="email" type="email" inputMode="email" maxLength={200} className={field} autoComplete="email" onInput={() => fix('email')} {...inv('email')} /></div>
      <div><FieldLabel htmlFor="phone" optional>Téléphone</FieldLabel><input id="phone" name="phone" type="tel" maxLength={30} className={field} autoComplete="tel" /></div>
      <div><FieldLabel htmlFor="atelier">Nom de l’atelier</FieldLabel><input id="atelier" name="atelier" maxLength={120} className={field} autoComplete="organization" onInput={() => fix('atelier')} {...inv('atelier')} /></div>
      <div><FieldLabel htmlFor="url" optional>Site actuel</FieldLabel><input id="url" name="url" maxLength={200} placeholder="www.…" className={field} autoComplete="url" /></div>
      <div className="sm:col-span-2">
        <FieldLabel id="platform-label" optional>Plateforme actuelle</FieldLabel>
        <Listbox id="platform" options={PLATFORMS} value={platform} onChange={setPlatform} placeholder="Choisir…" labelledBy="platform-label" />
      </div>
      <div id="needs" tabIndex={-1} className="outline-none sm:col-span-2">
        <FieldLabel id="needs-label">Vos besoins</FieldLabel>
        <NeedTiles value={needs} onChange={(v) => { setNeeds(v); fix('needs'); }} invalid={invalid.has('needs')} />
      </div>
      <div className="sm:col-span-2">
        <FieldLabel id="offer-label" optional>Offre qui vous intéresse</FieldLabel>
        <ChoiceTiles name="offer" options={OFFERS} value={offer} onChange={setOffer} labelledBy="offer-label" />
      </div>
      <div className="sm:col-span-2">
        <FieldLabel id="timing-label" optional>Délai souhaité</FieldLabel>
        <ChoiceTiles name="timing" options={TIMINGS} value={timing} onChange={setTiming} labelledBy="timing-label" />
      </div>
      <div className="sm:col-span-2">
        <FieldLabel htmlFor="message" optional>Votre projet en quelques mots</FieldLabel>
        <textarea id="message" name="message" rows={5} maxLength={5000} placeholder="Vos bijoux, vos clientes, ce que le site doit faire…" className={cn(fieldBase, 'resize-y px-4 py-3 placeholder:text-ink/45')} />
      </div>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <Turnstile resetKey={attempt} className="sm:col-span-2 empty:hidden" />
      {state === 'error' && <p role="alert" className="text-[14px] text-rose-600 sm:col-span-2">{error}</p>}
      <button disabled={state === 'sending'} className="flex h-12 items-center justify-center gap-2 border border-garnet-800/40 bg-garnet-600 font-mono text-[13px] text-white shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.15)] transition-colors hover:bg-garnet-800 disabled:opacity-60 sm:col-span-2">
        {state === 'sending' && <Loader2 className="size-4 animate-spin" />} Envoyer ma demande de devis
      </button>
      <p className="text-[12.5px] text-muted sm:col-span-2">Gratuit et sans engagement. Vos coordonnées servent uniquement à vous répondre.</p>
    </form>
  );
}
