'use client';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from '@/components/icons';
import { cn } from '@/lib';

/* Contrôles de formulaire du site (aucun <select> natif) : angles droits, lavande, ombre décalée au focus. */

export const fieldBase = 'w-full border border-ink/15 bg-white text-[15px] outline-none transition-[border-color,box-shadow] hover:border-ink/30 focus:border-garnet-400 focus:shadow-[3px_3px_0_0_var(--garnet-200)] aria-[invalid=true]:border-rose-400';

export function FieldLabel({ htmlFor, id, children, optional }: { htmlFor?: string; id?: string; children: React.ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} id={id} className="mb-1.5 flex items-baseline justify-between font-mono text-[11.5px] tracking-wide text-ink/70 uppercase">
      {children}
      {optional && <span className="normal-case tracking-normal text-muted">facultatif</span>}
    </label>
  );
}

/** Hauteur max d'une liste déroulante (≈ 7 options sans défilement). */
const LIST_MAX = 340;

export type Choice = { value: string; label: string; hint?: string };

/**
 * Cases à choix unique (vrais boutons radio, donc clavier natif ↑↓←→ et FormData).
 * Pour 2 à 6 options : tout est visible, un seul clic.
 */
export function ChoiceTiles({ name, options, value, onChange, invalid, labelledBy, columns = 2 }: {
  name: string; options: Choice[]; value: string; onChange: (v: string) => void; invalid?: boolean; labelledBy?: string; columns?: 2 | 4;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-invalid={invalid || undefined} className={cn('grid gap-2', columns === 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2')}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <label key={o.value} className={cn(
            'group relative flex cursor-pointer items-start gap-3 border bg-white px-3.5 py-3 transition-[border-color,box-shadow,background-color] has-[:focus-visible]:shadow-[3px_3px_0_0_var(--garnet-200)]',
            on ? 'border-garnet-600 bg-garnet-50 shadow-[3px_3px_0_0_var(--garnet-200)]' : invalid ? 'border-rose-400' : 'border-ink/15 hover:border-ink/30',
          )}>
            <input type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)} className="peer sr-only" />
            <span aria-hidden className={cn('mt-0.5 grid size-4 shrink-0 place-items-center border transition-colors', on ? 'border-garnet-600 bg-garnet-600 text-white' : 'border-ink/25 bg-white')}>
              {on && <Check className="size-3" strokeWidth={2.5} />}
            </span>
            <span className="min-w-0">
              <span className={cn('block text-[14.5px] leading-tight font-medium', on ? 'text-garnet-800' : 'text-ink')}>{o.label}</span>
              {o.hint && <span className="mt-0.5 block text-[12.5px] leading-snug text-muted">{o.hint}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** Boutons segmentés (2 à 4 options courtes), radiogroup accessible. */
export function Segmented<T extends string | number>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex border border-ink/15 bg-white p-0.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <label key={String(o.value)} className={cn('flex-1 cursor-pointer px-2 py-2 text-center text-[13px] leading-tight transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-garnet-400', on ? 'bg-garnet-600 text-white' : 'text-ink/70 hover:bg-garnet-50 hover:text-ink')}>
            <input type="radio" name={name} checked={on} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

/**
 * Liste déroulante maison (pattern ARIA « select-only combobox ») :
 * Entrée/Espace/↓ ouvrent, ↑↓ Début Fin naviguent, une lettre saute à l'option, Échap ferme,
 * clic extérieur ferme. Valeur postée via un input caché (`name`).
 */
export function Listbox({ id, name, options, value, onChange, placeholder = 'Choisir…', labelledBy, ariaLabel, invalid, className }: {
  id?: string; name?: string; options: Choice[]; value: string; onChange: (v: string) => void; placeholder?: string; labelledBy?: string;
  ariaLabel?: string; invalid?: boolean; className?: string;
}) {
  const auto = useId();
  const listId = `${id ?? auto}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value);
  const typed = useRef({ s: '', t: 0 });
  // Placement façon menu natif : vers le bas si la liste y tient, sinon du côté le plus spacieux.
  const [place, setPlace] = useState({ up: false, max: LIST_MAX });
  const measure = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const GAP = 6, MARGIN = 12;
    const header = document.querySelector('header')?.getBoundingClientRect();
    const top = header && header.bottom > 0 && header.bottom < r.top ? header.bottom : 0; // en-tête fixe : ne pas passer dessous
    const below = window.innerHeight - r.bottom - GAP - MARGIN;
    const above = r.top - top - GAP - MARGIN;
    const wanted = Math.min(LIST_MAX, (list.current?.scrollHeight ?? LIST_MAX) + 2);
    const up = below < wanted && above > below;
    setPlace({ up, max: Math.max(120, Math.min(LIST_MAX, up ? above : below)) });
  }, []);
  useLayoutEffect(() => {
    if (!open) return;
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, { capture: true }); };
  }, [open, measure]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => { if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [open, active]);

  const openAt = (i?: number) => { setActive(i ?? Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const pick = (i: number) => { onChange(options[i]!.value); setOpen(false); btn.current?.focus(); };
  const jump = (key: string) => {
    const now = Date.now();
    typed.current = { s: (now - typed.current.t < 600 ? typed.current.s : '') + key.toLowerCase(), t: now };
    const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const i = options.findIndex((o) => n(o.label).startsWith(n(typed.current.s)));
    if (i < 0) return;
    setActive(i);
    if (!open) onChange(options[i]!.value); // fermé : sélection directe, comme un menu natif
  };

  const onKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openAt(); }
      else if (e.key.length === 1 && /\S/.test(e.key)) jump(e.key);
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(last, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(last); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) jump(e.key);
  };

  return (
    <div ref={root} className="relative">
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={btn} id={id} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
        aria-labelledby={labelledBy ? `${labelledBy} ${id ?? auto}` : undefined} aria-label={labelledBy ? undefined : ariaLabel} aria-invalid={invalid || undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openAt())} onKeyDown={onKey}
        className={cn(fieldBase, 'flex h-12 items-center gap-3 px-4 text-left', open && 'border-garnet-400 shadow-[3px_3px_0_0_var(--garnet-200)]', className)}
      >
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-ink/45')}>{selected?.label ?? placeholder}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-garnet-600 transition-transform duration-300', open && 'rotate-180')} strokeWidth={1.75} />
      </button>
      <ul
        ref={list} id={listId} role="listbox" tabIndex={-1} aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : ariaLabel}
        style={{ maxHeight: place.max }}
        className={cn(
          'absolute inset-x-0 z-30 overflow-y-auto overscroll-contain border border-ink/15 bg-white p-1 shadow-[6px_8px_0_-1px_oklch(0.55_0.17_20/0.08),0_24px_48px_-24px_oklch(0.36_0.12_20/0.35)] transition-[opacity,transform] duration-200',
          place.up ? 'bottom-[calc(100%+6px)] origin-bottom' : 'top-[calc(100%+6px)] origin-top',
          open ? 'visible translate-y-0 opacity-100' : cn('invisible opacity-0', place.up ? 'translate-y-1' : '-translate-y-1'),
        )}
      >
        {options.map((o, i) => {
          const sel = o.value === value;
          return (
            <li
              key={o.value} id={`${listId}-${i}`} data-i={i} role="option" aria-selected={sel}
              onPointerMove={() => setActive(i)} onClick={() => pick(i)}
              className={cn('flex cursor-pointer items-center gap-3 px-3 py-2.5 text-[14.5px] select-none', i === active ? 'bg-garnet-50 text-garnet-800' : 'text-ink', sel && 'font-medium')}
            >
              <span className="min-w-0 flex-1">{o.label}{o.hint && <span className="block text-[12.5px] font-normal text-muted">{o.hint}</span>}</span>
              {sel && <Check className="size-4 shrink-0 text-garnet-600" strokeWidth={2} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
