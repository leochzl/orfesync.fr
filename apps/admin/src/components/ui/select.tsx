'use client';
import { Children, Fragment, isValidElement, useMemo, useRef, useState } from 'react';
import { Popover as P } from 'radix-ui';
import { Command } from 'cmdk';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type SelectOption = {
  value: string;
  label: string;
  /** Ligne secondaire (âge, profession, tarif…) — aussi indexée par la recherche. */
  hint?: string;
  /** Visuel à gauche (icône, avatar, pastille). */
  leading?: React.ReactNode;
  /** Groupe d'affichage (en-tête de section). */
  group?: string;
  /** Mots-clés supplémentaires pour la recherche. */
  keywords?: string[];
  disabled?: boolean;
};

/** Normalise pour une recherche insensible à la casse et aux accents (« éloïse » ≈ « eloise »). */
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

function score(haystack: string, query: string): number {
  const q = norm(query);
  if (!q) return 1;
  const h = norm(haystack);
  const terms = q.split(/\s+/);
  if (!terms.every((t) => h.includes(t))) return 0;
  // Bonus si un mot commence par la recherche (« ma » → « Martin » avant « Emma »)
  return h.split(/\s+/).some((w) => w.startsWith(terms[0] ?? '')) ? 1 : 0.5;
}

type SelectProps = {
  value: string | number | undefined | null;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Afficher le champ de recherche. Par défaut : dès 6 options. */
  searchable?: boolean;
  /** Bouton pour vider la sélection (valeur ''). */
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
  id?: string;
  'aria-label'?: string;
};

export function Select({
  value, onValueChange, options, placeholder = 'Choisir…', searchPlaceholder = 'Rechercher…', emptyText = 'Aucun résultat',
  searchable, clearable, disabled, className, contentClassName, id, ...aria
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const current = value === undefined || value === null ? '' : String(value);
  const selected = options.find((o) => o.value === current);
  const showSearch = searchable ?? options.length > 5;

  const groups = useMemo(() => {
    const m = new Map<string, SelectOption[]>();
    for (const o of options) {
      const g = o.group ?? '';
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(o);
    }
    return [...m.entries()];
  }, [options]);

  const pick = (v: string) => {
    onValueChange(v);
    setOpen(false);
  };

  return (
    <P.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery('');
      }}
    >
      <P.Trigger asChild disabled={disabled}>
        <button
          type="button"
          id={id}
          aria-label={aria['aria-label']}
          role="combobox"
          aria-expanded={open}
          onKeyDown={(e) => {
            // Taper une lettre sur le champ fermé ouvre la liste et lance la recherche
            if (!open && showSearch && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
              e.preventDefault();
              setQuery(e.key);
              setOpen(true);
            }
          }}
          className={cn(
            'group/select flex h-9 pointer-coarse:h-11 w-full min-w-0 items-center gap-2 border border-foreground/15 bg-surface px-3 text-left text-sm transition-[border-color,box-shadow]',
            'hover:border-foreground/30 focus-visible:border-brand-400 focus-visible:outline-none focus-visible:shadow-[3px_3px_0_0_var(--brand-200)]',
            'data-[state=open]:border-brand-400 data-[state=open]:shadow-[3px_3px_0_0_var(--brand-200)] disabled:cursor-not-allowed disabled:opacity-50',
            className,
          )}
        >
          {selected?.leading && <span className="flex shrink-0 items-center">{selected.leading}</span>}
          <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-muted-foreground/80')}>{selected?.label ?? placeholder}</span>
          {clearable && selected && current !== '' ? (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Effacer"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onValueChange('');
              }}
              className="grid size-5 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </span>
          ) : (
            <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover/select:text-foreground" />
          )}
        </button>
      </P.Trigger>
      <P.Portal>
        <P.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(e) => {
            requestAnimationFrame(() => listRef.current?.querySelector('[cmdk-item][data-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
            if (!showSearch) {
              e.preventDefault();
              listRef.current?.focus();
            }
          }}
          className={cn(
            'z-[60] w-[var(--radix-popover-trigger-width)] min-w-60 max-w-[min(28rem,calc(100vw-1.5rem))] overflow-hidden border bg-surface shadow-pop',
            'origin-[var(--radix-popover-content-transform-origin)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.97] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97]',
            contentClassName,
          )}
        >
          <Command
            ref={listRef}
            tabIndex={-1}
            loop
            defaultValue={current || undefined}
            filter={(v, search, keywords) => score([...(keywords ?? [])].join(' '), search)}
            className="outline-none"
          >
            {showSearch && (
              <div className="flex items-center gap-2 border-b px-3">
                <Search className="size-4 shrink-0 text-muted-foreground" />
                <Command.Input
                  value={query}
                  onValueChange={setQuery}
                  placeholder={searchPlaceholder}
                  className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground/80"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} className="rounded-md p-0.5 text-muted-foreground hover:bg-muted" aria-label="Effacer la recherche">
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            )}
            <Command.List className="max-h-72 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]">
              <Command.Empty className="flex flex-col items-center gap-1 px-3 py-6 text-center text-sm text-muted-foreground">
                <Search className="mb-1 size-4 opacity-60" />
                {emptyText}
                {query && <span className="text-xs">pour « {query} »</span>}
              </Command.Empty>
              {groups.map(([g, opts]) => (
                <Command.Group
                  key={g || '_'}
                  heading={g || undefined}
                  className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground"
                >
                  {opts.map((o) => {
                    const isSel = o.value === current;
                    return (
                      <Command.Item
                        key={o.value || '__empty'}
                        value={o.value || '__empty'}
                        keywords={[o.label, o.hint ?? '', ...(o.keywords ?? [])]}
                        disabled={o.disabled}
                        onSelect={() => pick(o.value)}
                        className={cn(
                          'relative flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 pointer-coarse:py-3 text-sm outline-none transition-colors',
                          'data-[selected=true]:bg-brand-50 data-[selected=true]:text-brand-800 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-45',
                          o.value === '' && 'text-muted-foreground',
                        )}
                      >
                        {o.leading && <span className="flex shrink-0 items-center">{o.leading}</span>}
                        <span className="min-w-0 flex-1">
                          <span className={cn('block truncate', isSel && 'font-medium text-primary-strong')}>{o.label}</span>
                          {o.hint && <span className="block truncate text-xs text-muted-foreground">{o.hint}</span>}
                        </span>
                        {isSel && <Check className="size-4 shrink-0 text-primary-strong" />}
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}

/* ---------- Compatibilité : <NativeSelect> + <option> → Select custom ---------- */

type OptionEl = React.ReactElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean; label?: string }>;

const textOf = (n: React.ReactNode): string =>
  n == null || typeof n === 'boolean' ? '' : typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(textOf).join('') : isValidElement<{ children?: React.ReactNode }>(n) ? textOf(n.props.children) : '';

function collect(children: React.ReactNode, group?: string, out: SelectOption[] = []): SelectOption[] {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as OptionEl;
    if (c.type === Fragment) collect(el.props.children, group, out);
    else if (c.type === 'optgroup') collect(el.props.children, el.props.label, out);
    else if (c.type === 'option') {
      const label = textOf(el.props.children).replace(/\s+/g, ' ').trim();
      const v = el.props.value ?? label;
      // « — Choisir — » : on garde le libellé sans les tirets décoratifs
      out.push({ value: String(v), label: String(v) === '' ? label.replace(/^[—–-]\s*|\s*[—–-]$/g, '') || '—' : label, group, disabled: el.props.disabled });
    }
  });
  return out;
}

/**
 * Remplaçant « drop-in » du <select> natif : mêmes enfants <option>, même onChange(e.target.value).
 * Rendu = sélecteur custom avec recherche. Pour des options riches (avatar, sous-titre), utiliser <Select>.
 */
export function NativeSelect({
  value, onChange, children, className, disabled, id, placeholder, searchable,
}: {
  value?: string | number | readonly string[];
  onChange?: (e: { target: { value: string }; currentTarget: { value: string } }) => void;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  searchable?: boolean;
}) {
  const options = collect(children);
  const v = Array.isArray(value) ? value[0] : (value as string | number | undefined);
  return (
    <Select
      id={id}
      value={v ?? options[0]?.value ?? ''}
      onValueChange={(nv) => onChange?.({ target: { value: nv }, currentTarget: { value: nv } })}
      options={options}
      className={className}
      disabled={disabled}
      placeholder={placeholder}
      searchable={searchable}
    />
  );
}
