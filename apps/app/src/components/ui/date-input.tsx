'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Popover as P } from 'radix-ui';
import {
  addDays, addMonths, differenceInMonths, endOfWeek, format, isSameDay, isSameMonth, isValid, parseISO, startOfMonth, startOfWeek, subYears,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const ISO = 'yyyy-MM-dd';
const toDate = (iso?: string | null) => {
  if (!iso) return undefined;
  const d = parseISO(iso);
  return isValid(d) ? d : undefined;
};
const toIso = (d: Date) => format(d, ISO);
const display = (iso?: string | null) => {
  const d = toDate(iso);
  return d ? format(d, 'dd/MM/yyyy') : '';
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Masque JJ/MM/AAAA : insère les « / », complète « 1/ » en « 01/ ». */
function maskDate(raw: string, deleting: boolean): string {
  const segs: string[] = [];
  let cur = '';
  for (const ch of raw) {
    if (/\d/.test(ch)) {
      cur += ch;
      if (segs.length < 2 && cur.length === 2) {
        segs.push(cur);
        cur = '';
      }
    } else if (cur && segs.length < 2) {
      segs.push(cur.padStart(2, '0'));
      cur = '';
    }
  }
  let out = segs.length ? segs.join('/') + '/' + cur.slice(0, 4) : cur;
  if (deleting && out.endsWith('/')) out = out.slice(0, -1);
  return out;
}

/** « 12/03/2018 » → Date. `loose` accepte l'année sur 2 chiffres (18 → 2018, 95 → 1995). */
function parseText(t: string, loose: boolean): Date | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t.trim());
  if (!m) return undefined;
  let y = Number(m[3]);
  if (m[3]!.length === 2) {
    if (!loose) return undefined;
    const yy = new Date().getFullYear() % 100;
    y += y <= yy ? 2000 : 1900;
  }
  const mo = Number(m[2]) - 1;
  const d = new Date(y, mo, Number(m[1]));
  return d.getMonth() === mo && d.getDate() === Number(m[1]) ? d : undefined;
}

function formatAge(birth: Date, ref = new Date()): string {
  const months = differenceInMonths(ref, birth);
  if (months < 0) return '';
  if (months < 24) return `${months} mois`;
  const y = Math.floor(months / 12);
  const r = months % 12;
  return `${y} ans${r ? ` ${r} mois` : ''}`;
}

const fieldCls = cn(
  'group/field flex h-9 pointer-coarse:h-11 w-full min-w-0 items-center gap-2 border border-foreground/15 bg-surface pl-2 pr-1.5 text-sm transition-[border-color,box-shadow]',
  'hover:border-foreground/30 focus-within:border-lav-400 focus-within:shadow-[3px_3px_0_0_var(--lav-200)]',
  'data-[open=true]:border-lav-400 data-[open=true]:shadow-[3px_3px_0_0_var(--lav-200)]',
  'data-[invalid=true]:border-danger data-[invalid=true]:shadow-[3px_3px_0_0_var(--danger-soft)]',
  'aria-disabled:pointer-events-none aria-disabled:opacity-50',
);
const popCls = cn(
  'z-[60] overflow-hidden border bg-surface shadow-pop',
  'origin-[var(--radix-popover-content-transform-origin)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.97] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97]',
);

/* ------------------------------------------------------------------ */
/* DateInput                                                           */
/* ------------------------------------------------------------------ */

type DateInputProps = {
  /** Valeur ISO `yyyy-MM-dd` (ou '' / undefined). */
  value: string | undefined | null;
  onValueChange: (iso: string) => void;
  /** `birth` : pas de date future, calendrier ouvert sur les années, âge affiché. */
  kind?: 'default' | 'birth';
  min?: string;
  max?: string;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
};

/**
 * Champ date pro : saisie clavier masquée (JJ/MM/AAAA, « 1/3/18 » accepté)
 * + calendrier en popover (jours → mois → années, navigation clavier complète).
 */
export function DateInput({
  value, onValueChange, kind = 'default', min, max, placeholder = 'JJ/MM/AAAA', clearable = true, disabled, className, id, ...aria
}: DateInputProps) {
  const birth = kind === 'birth';
  const today = useMemo(() => new Date(), []);
  const minIso = min ?? (birth ? '1920-01-01' : '1900-01-01');
  const maxIso = max ?? (birth ? toIso(today) : '2100-12-31');
  const inRange = (d: Date) => {
    const s = toIso(d);
    return s >= minIso && s <= maxIso;
  };
  const selected = toDate(value);

  const [text, setText] = useState(() => display(value));
  const [invalid, setInvalid] = useState(false);
  const [open, setOpen] = useState(false);
  const [gridFocus, setGridFocus] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(selected ?? (birth ? subYears(today, 8) : today)));
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Valeur modifiée de l'extérieur → resynchronise le texte
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    const p = parseText(text, true);
    if ((p ? toIso(p) : '') !== (value ?? '')) {
      setText(display(value));
      setInvalid(false);
    }
  }

  const openPicker = (focusGrid: boolean) => {
    if (disabled) return;
    setMonth(startOfMonth(selected ?? (birth ? subYears(today, 8) : today)));
    setGridFocus(focusGrid);
    setOpen(true);
  };

  const commitText = () => {
    if (!text.trim()) {
      if (clearable && value) onValueChange('');
      else if (!clearable) setText(display(value));
      setInvalid(false);
      return;
    }
    const d = parseText(text, true);
    if (d && inRange(d)) {
      if (toIso(d) !== value) onValueChange(toIso(d));
      setText(format(d, 'dd/MM/yyyy'));
    } else setText(display(value));
    setInvalid(false);
  };

  const pick = (d: Date) => {
    onValueChange(toIso(d));
    setText(format(d, 'dd/MM/yyyy'));
    setInvalid(false);
    setOpen(false);
    inputRef.current?.focus();
  };

  const clear = () => {
    onValueChange('');
    setText('');
    setInvalid(false);
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <P.Root open={open} onOpenChange={setOpen}>
      <P.Anchor asChild>
        <div ref={wrapRef} data-open={open} data-invalid={invalid} aria-disabled={disabled || undefined} className={cn(fieldCls, className)}>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Ouvrir le calendrier"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (open ? setOpen(false) : openPicker(true))}
            className="grid size-6 pointer-coarse:size-11 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground group-data-[open=true]/field:text-primary"
          >
            <CalendarDays className="size-4" />
          </button>
          <input
            ref={inputRef}
            id={id}
            aria-label={aria['aria-label']}
            value={text}
            disabled={disabled}
            placeholder={placeholder}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            maxLength={10}
            aria-invalid={invalid || undefined}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => !open && openPicker(false)}
            onChange={(e) => {
              const deleting = ((e.nativeEvent as InputEvent).inputType ?? '').startsWith('delete');
              const t = maskDate(e.target.value, deleting);
              setText(t);
              const d = parseText(t, false);
              if (d && inRange(d)) {
                setInvalid(false);
                onValueChange(toIso(d));
                setMonth(startOfMonth(d));
              } else {
                setInvalid(t.length === 10);
                if (!t && clearable && value) onValueChange('');
              }
            }}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && (e.altKey || !open)) {
                e.preventDefault();
                openPicker(true);
              } else if (e.key === 'ArrowDown' && open) {
                e.preventDefault();
                setGridFocus(true);
              } else if (e.key === 'Enter') {
                e.preventDefault();
                commitText();
                setOpen(false);
              } else if (e.key === 'Tab' && open) setOpen(false);
            }}
            className="h-full min-w-0 flex-1 bg-transparent tabular-nums tracking-[0.01em] outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
          />
          {birth && selected && !invalid && (
            <span className="shrink-0 rounded-md bg-primary-soft px-1.5 py-0.5 text-[11.5px] font-medium text-primary-strong">{formatAge(selected, today)}</span>
          )}
          {clearable && text && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Effacer la date"
              onMouseDown={(e) => e.preventDefault()}
              onClick={clear}
              className="grid size-5 pointer-coarse:size-8 pointer-coarse:opacity-100 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground group-hover/field:opacity-100 group-focus-within/field:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </P.Anchor>
      <P.Portal>
        <P.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            const a = document.activeElement;
            if (!a || a === document.body) inputRef.current?.focus({ preventScroll: true });
          }}
          onInteractOutside={(e) => {
            if (wrapRef.current?.contains(e.target as Node)) e.preventDefault();
          }}
          className={cn(popCls, 'w-[296px] p-3')}
        >
          <Calendar
            selected={selected}
            month={month}
            onMonth={setMonth}
            onSelect={pick}
            today={today}
            minIso={minIso}
            maxIso={maxIso}
            initialView={birth && !selected ? 'years' : 'days'}
            focusGrid={gridFocus}
          />
          {(!birth || (clearable && selected)) && (
            <div className="mt-2 flex items-center justify-between border-t pt-2">
              {!birth && inRange(today) ? (
                <button type="button" onClick={() => pick(today)} className="rounded-md px-2 py-1 text-[12.5px] font-medium text-primary-strong hover:bg-primary-soft pointer-coarse:px-3 pointer-coarse:py-2.5">
                  Aujourd’hui
                </button>
              ) : <span />}
              {clearable && selected && (
                <button type="button" onClick={clear} className="rounded-md px-2 py-1 text-[12.5px] text-muted-foreground hover:bg-muted hover:text-foreground pointer-coarse:px-3 pointer-coarse:py-2.5">
                  Effacer
                </button>
              )}
            </div>
          )}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Calendar                                                            */
/* ------------------------------------------------------------------ */

type View = 'days' | 'months' | 'years';
const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function Calendar({
  selected, month, onMonth, onSelect, today, minIso, maxIso, initialView, focusGrid,
}: {
  selected?: Date;
  month: Date;
  onMonth: (d: Date) => void;
  onSelect: (d: Date) => void;
  today: Date;
  minIso: string;
  maxIso: string;
  initialView: View;
  focusGrid: boolean;
}) {
  const [view, setView] = useState<View>(initialView);
  const minD = parseISO(minIso);
  const maxD = parseISO(maxIso);
  const clamp = (d: Date) => (d < minD ? minD : d > maxD ? maxD : d);
  const inRange = (d: Date) => {
    const s = toIso(d);
    return s >= minIso && s <= maxIso;
  };
  const initialCursor = () => clamp(selected && isSameMonth(selected, month) ? selected : isSameMonth(today, month) ? today : month);
  const [cursor, setCursor] = useState<Date>(initialCursor);
  if (!isSameMonth(cursor, month) && view === 'days') setCursor(initialCursor());

  const gridRef = useRef<HTMLDivElement>(null);
  const kb = useRef(focusGrid);
  if (focusGrid) kb.current = true;
  useEffect(() => {
    if (kb.current && view === 'days') gridRef.current?.querySelector<HTMLButtonElement>('[data-cursor="true"]')?.focus();
  }, [cursor, view, focusGrid]);

  const moveCursor = (d: Date) => {
    const c = clamp(d);
    kb.current = true;
    setCursor(c);
    if (!isSameMonth(c, month)) onMonth(startOfMonth(c));
  };
  const goMonth = (delta: number) => {
    onMonth(addMonths(month, delta));
    setCursor((c) => clamp(addMonths(c, delta)));
  };

  const days = useMemo(() => {
    const start = startOfWeek(month, { weekStartsOn: 1 });
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [month]);

  const year = month.getFullYear();
  const canPrev = view === 'days' ? toIso(addDays(month, -1)) >= minIso : view === 'months' ? year > minD.getFullYear() : false;
  const canNext = view === 'days' ? toIso(addMonths(month, 1)) <= maxIso : view === 'months' ? year < maxD.getFullYear() : false;

  const headBtn = 'rounded-md px-1.5 py-1 text-[14px] font-semibold tracking-tight transition-colors hover:bg-muted';
  const navBtn = 'grid size-8 place-items-center rounded-lg pointer-coarse:size-11 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30';

  return (
    <div>
      <div className="mb-2 flex h-8 items-center justify-between">
        <div className="flex items-center">
          {view === 'days' && (
            <button type="button" className={headBtn} onClick={() => setView('months')}>
              {cap(format(month, 'LLLL', { locale: fr }))}
            </button>
          )}
          <button
            type="button"
            className={cn(headBtn, view === 'years' && 'text-primary-strong')}
            onClick={() => setView(view === 'years' ? 'months' : 'years')}
          >
            {view === 'years' ? 'Choisir l’année' : year}
          </button>
        </div>
        {view !== 'years' && (
          <div className="flex items-center gap-0.5">
            <button type="button" aria-label="Précédent" disabled={!canPrev} className={navBtn} onClick={() => (view === 'days' ? goMonth(-1) : onMonth(addMonths(month, -12)))}>
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" aria-label="Suivant" disabled={!canNext} className={navBtn} onClick={() => (view === 'days' ? goMonth(1) : onMonth(addMonths(month, 12)))}>
              <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>

      <div className="h-[244px]">
        {view === 'days' && (
          <div
            ref={gridRef}
            role="grid"
            aria-label={format(month, 'LLLL yyyy', { locale: fr })}
            onKeyDown={(e) => {
              const k = e.key;
              let n: Date | undefined;
              if (k === 'ArrowLeft') n = addDays(cursor, -1);
              else if (k === 'ArrowRight') n = addDays(cursor, 1);
              else if (k === 'ArrowUp') n = addDays(cursor, -7);
              else if (k === 'ArrowDown') n = addDays(cursor, 7);
              else if (k === 'PageUp') n = addMonths(cursor, e.shiftKey ? -12 : -1);
              else if (k === 'PageDown') n = addMonths(cursor, e.shiftKey ? 12 : 1);
              else if (k === 'Home') n = startOfWeek(cursor, { weekStartsOn: 1 });
              else if (k === 'End') n = endOfWeek(cursor, { weekStartsOn: 1 });
              if (n) {
                e.preventDefault();
                moveCursor(n);
              }
            }}
          >
            <div className="grid h-7 grid-cols-7 items-center text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {WEEKDAYS.map((w, i) => <span key={i}>{w}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {days.map((d) => {
                const out = !isSameMonth(d, month);
                const sel = !!selected && isSameDay(d, selected);
                const isToday = isSameDay(d, today);
                const off = !inRange(d);
                const isCursor = isSameDay(d, cursor);
                return (
                  <button
                    key={d.toISOString()}
                    type="button"
                    role="gridcell"
                    tabIndex={isCursor ? 0 : -1}
                    data-cursor={isCursor}
                    aria-selected={sel}
                    aria-label={format(d, 'EEEE d MMMM yyyy', { locale: fr })}
                    disabled={off}
                    onClick={() => onSelect(d)}
                    className={cn(
                      'relative mx-auto grid size-9 place-items-center rounded-lg text-[13px] tabular-nums outline-none transition-colors',
                      'hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50',
                      out && 'text-muted-foreground/45',
                      isToday && !sel && 'font-semibold text-primary-strong',
                      sel && 'bg-primary font-medium text-primary-foreground hover:bg-primary-strong',
                      off && 'pointer-events-none opacity-30',
                    )}
                  >
                    {d.getDate()}
                    {isToday && <span className={cn('absolute bottom-1 size-1 rounded-full', sel ? 'bg-primary-foreground' : 'bg-primary')} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {view === 'months' && (
          <div className="grid h-full grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, i) => {
              const first = new Date(year, i, 1);
              const last = new Date(year, i + 1, 0);
              const off = toIso(last) < minIso || toIso(first) > maxIso;
              const sel = !!selected && selected.getFullYear() === year && selected.getMonth() === i;
              const cur = today.getFullYear() === year && today.getMonth() === i;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={off}
                  onClick={() => {
                    onMonth(first);
                    setView('days');
                  }}
                  className={cn(
                    'rounded-lg text-[13px] capitalize transition-colors hover:bg-muted',
                    cur && !sel && 'font-semibold text-primary-strong',
                    sel && 'bg-primary font-medium text-primary-foreground hover:bg-primary-strong',
                    off && 'pointer-events-none opacity-30',
                  )}
                >
                  {format(first, 'LLL', { locale: fr }).replace('.', '')}
                </button>
              );
            })}
          </div>
        )}

        {view === 'years' && <YearGrid year={year} selectedYear={selected?.getFullYear()} currentYear={today.getFullYear()} min={minD.getFullYear()} max={maxD.getFullYear()} onPick={(y) => {
          onMonth(clamp(new Date(y, month.getMonth(), 1)));
          setView('months');
        }} />}
      </div>
    </div>
  );
}

function YearGrid({ year, selectedYear, currentYear, min, max, onPick }: { year: number; selectedYear?: number; currentYear: number; min: number; max: number; onPick: (y: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-focus="true"]')?.scrollIntoView({ block: 'center' });
  }, []);
  const years = Array.from({ length: max - min + 1 }, (_, i) => max - i);
  return (
    <div ref={ref} className="grid h-full grid-cols-4 content-start gap-1.5 overflow-y-auto overscroll-contain pr-0.5 [scrollbar-width:thin]">
      {years.map((y) => {
        const sel = y === selectedYear;
        return (
          <button
            key={y}
            type="button"
            data-focus={y === year}
            onClick={() => onPick(y)}
            className={cn(
              'h-9 rounded-lg text-[13px] tabular-nums transition-colors hover:bg-muted',
              y === currentYear && !sel && 'font-semibold text-primary-strong',
              y === year && !sel && 'bg-muted',
              sel && 'bg-primary font-medium text-primary-foreground hover:bg-primary-strong',
            )}
          >
            {y}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* TimeInput                                                           */
/* ------------------------------------------------------------------ */

function maskTime(raw: string, deleting: boolean): string {
  let h = '';
  let m = '';
  let sep = false;
  for (const ch of raw) {
    if (/\d/.test(ch)) {
      if (!sep) {
        h += ch;
        if (h.length === 1 && Number(h) > 2) {
          h = '0' + h;
          sep = true;
        } else if (h.length === 2) sep = true;
      } else if (m.length < 2) m += ch;
    } else if (h && !sep) {
      h = h.padStart(2, '0');
      sep = true;
    }
  }
  let out = h + (sep ? ':' : '') + m;
  if (deleting && out.endsWith(':')) out = out.slice(0, -1);
  return out;
}

/** « 9 », « 9h », « 9h3 », « 0930 », « 09:30 » → « 09:30 ». */
function parseTime(t: string, loose: boolean): string | undefined {
  const s = t.trim();
  const m = loose ? /^(\d{1,2})(?:\s*[:hH]\s*(\d{0,2}))?$/.exec(s) : /^(\d{2}):(\d{2})$/.exec(s);
  if (!m) return undefined;
  const h = Number(m[1]);
  const mm = m[2] ? Number(m[2].length === 1 ? m[2] + '0' : m[2]) : 0;
  if (h > 23 || mm > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

type TimeInputProps = {
  /** Valeur `HH:mm` (ou ''). */
  value: string | undefined | null;
  onValueChange: (time: string) => void;
  /** Pas de la liste de suggestions, en minutes (la saisie reste libre). */
  step?: number;
  /** Plage proposée dans la liste. */
  from?: string;
  to?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
};

/** Champ heure : saisie libre masquée (« 930 », « 9h30 ») + liste de créneaux filtrée. */
export function TimeInput({
  value, onValueChange, step = 15, from = '07:00', to = '21:00', placeholder = 'HH:MM', disabled, className, id, ...aria
}: TimeInputProps) {
  const times = useMemo(() => {
    const out: string[] = [];
    for (let n = toMin(from); n <= toMin(to); n += step) out.push(fromMin(n));
    return out;
  }, [from, to, step]);

  const [text, setText] = useState(value ?? '');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if ((parseTime(text, false) ?? '') !== (value ?? '')) setText(value ?? '');
  }

  const nearest = (t?: string) => {
    const target = t ? toMin(t) : (() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); })();
    const i = times.findIndex((x) => toMin(x) >= target);
    return i === -1 ? times.length - 1 : i;
  };

  useEffect(() => {
    if (!open || hi < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hi, open]);

  const openList = () => {
    if (disabled) return;
    setHi(nearest(parseTime(text, true) ?? value ?? undefined));
    setOpen(true);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>('[data-hi="true"]')?.scrollIntoView({ block: 'center' }));
  };

  const pick = (t: string) => {
    onValueChange(t);
    setText(t);
    setOpen(false);
  };

  const commitText = () => {
    if (!text.trim()) {
      if (value) onValueChange('');
      return;
    }
    const t = parseTime(text, true);
    if (t) {
      if (t !== value) onValueChange(t);
      setText(t);
    } else setText(value ?? '');
  };

  return (
    <P.Root open={open} onOpenChange={setOpen}>
      <P.Anchor asChild>
        <div ref={wrapRef} data-open={open} aria-disabled={disabled || undefined} className={cn(fieldCls, 'min-w-[5.5rem] pointer-coarse:min-w-[6.75rem]', className)}>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Choisir une heure"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              inputRef.current?.focus();
              if (open) setOpen(false);
              else openList();
            }}
            className="grid size-6 pointer-coarse:size-11 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground group-data-[open=true]/field:text-primary"
          >
            <Clock className="size-3.5" />
          </button>
          <input
            ref={inputRef}
            id={id}
            aria-label={aria['aria-label']}
            value={text}
            disabled={disabled}
            placeholder={placeholder}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            maxLength={5}
            role="combobox"
            aria-expanded={open}
            onClick={() => !open && openList()}
            onChange={(e) => {
              const deleting = ((e.nativeEvent as InputEvent).inputType ?? '').startsWith('delete');
              const t = maskTime(e.target.value, deleting);
              setText(t);
              const full = parseTime(t, false);
              if (full) onValueChange(full);
              else if (!t && value) onValueChange('');
              // Surligne le premier créneau correspondant
              const i = t ? times.findIndex((x) => x.startsWith(t)) : -1;
              if (i >= 0) setHi(i);
              if (!open && t) setOpen(true);
            }}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (!open) return openList();
                setHi((h) => Math.max(0, Math.min(times.length - 1, (h < 0 ? nearest(value ?? undefined) : h) + (e.key === 'ArrowDown' ? 1 : -1))));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                const typed = parseTime(text, false);
                if (open && hi >= 0 && !typed) pick(times[hi]!);
                else {
                  commitText();
                  setOpen(false);
                }
              } else if (e.key === 'Tab' && open) setOpen(false);
            }}
            className="h-full min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
          />
        </div>
      </P.Anchor>
      <P.Portal>
        <P.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (wrapRef.current?.contains(e.target as Node)) e.preventDefault();
          }}
          className={cn(popCls, 'w-[max(var(--radix-popover-trigger-width),7.5rem)]')}
        >
          <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]">
            {times.map((t, i) => {
              const sel = t === value;
              return (
                <button
                  key={t}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  data-i={i}
                  data-hi={i === hi}
                  aria-selected={sel}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHi(i)}
                  onClick={() => pick(t)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm tabular-nums transition-colors',
                    i === hi && 'bg-primary-soft',
                    t.endsWith(':00') ? 'text-foreground' : 'text-foreground/75',
                    sel && 'font-medium text-primary-strong',
                  )}
                >
                  {t}
                  {sel && <Check className="size-3.5 text-primary-strong" />}
                </button>
              );
            })}
          </div>
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
