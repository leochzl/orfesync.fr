'use client';
/**
 * Filtres en pastilles (angles droits), un seul style dans toute l'app (docs/13_ERGONOMIE.md) :
 *   <FilterChips value={f} onChange={setF} options={[{ value: 'all', label: 'Toutes', count: 12 }, …]} />
 * Téléphone : une ligne pleine largeur qui défile (jamais coincée à côté d'un sélecteur), cibles de 44 px au doigt, `aria-pressed`.
 * Téléphone, `contain: inline-size` : la ligne ne pousse jamais la largeur de son parent (grille, carte), elle défile dans la place donnée.
 * `tone: 'danger'` colore le compteur (ex. en retard), `'primary'` le met en pastille pleine (étape à traiter).
 * `count: 0` reste affiché, `count: undefined` le masque. Filtre qu'on peut désactiver : `value=""` et basculer côté appelant.
 */
import { cn } from '@/lib/utils';

export interface FilterChipOption<T extends string> {
  value: T;
  label: React.ReactNode;
  count?: number;
  tone?: 'danger' | 'warning' | 'primary';
  icon?: React.ReactNode;
  title?: string;
}

export function FilterChips<T extends string>({ value, onChange, options, className, label = 'Filtrer' }: {
  value: T;
  onChange: (v: T) => void;
  options: FilterChipOption<T>[];
  className?: string;
  /** Libellé lu par les lecteurs d'écran. */
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex w-full min-w-0 gap-2 overflow-x-auto max-sm:[contain:inline-size] overscroll-x-contain pb-1 [scrollbar-width:none] sm:w-auto sm:pb-0 sm:pointer-fine:flex-wrap sm:pointer-fine:overflow-visible', className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            title={o.title}
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 text-[13px] transition-colors pointer-coarse:min-h-11 pointer-coarse:px-3.5 [&_svg]:size-3.5',
              on ? 'border-primary bg-primary-soft font-medium text-primary-strong' : 'bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground',
            )}
          >
            {o.icon}
            {o.label}
            {o.count !== undefined && <span className={cn('tabular text-[12px]', o.tone === 'danger' && o.count > 0 ? 'font-semibold text-danger' : o.tone === 'warning' && o.count > 0 ? 'text-warning' : o.tone === 'primary' && o.count > 0 ? 'bg-primary px-1.5 font-medium text-primary-foreground' : 'opacity-70')}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
