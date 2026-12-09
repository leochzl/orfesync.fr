'use client';
import { TRIAL_OPTIONS } from '@/lib/account';
import { cn } from '@/lib/utils';

/** Choix de la durée d'essai (segments). Contrôlé, ou non contrôlé via `name` dans un formulaire. */
export function TrialPicker({ value, onChange, name = 'trialDays' }: { value: number; onChange: (days: number) => void; name?: string }) {
  return (
    <div role="radiogroup" aria-label="Durée de l’essai gratuit" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {TRIAL_OPTIONS.map((o) => {
        const on = o.days === value;
        return (
          <button
            key={o.days}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.days)}
            className={cn(
              'flex flex-col items-start border px-3 py-2.5 text-left transition-[border-color,background-color,box-shadow]',
              on ? 'border-brand-400 bg-brand-50 shadow-[3px_3px_0_0_var(--brand-200)]' : 'border-foreground/15 bg-surface hover:border-foreground/30',
            )}
          >
            <span className={cn('text-[14px] font-medium', on && 'text-brand-800')}>{o.label}</span>
            <span className="font-mono text-[10.5px] text-muted-foreground">{o.days} j</span>
          </button>
        );
      })}
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
