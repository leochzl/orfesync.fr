import { cn } from '@/lib/utils';

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-9 w-full border border-foreground/15 bg-surface px-3 text-sm pointer-coarse:h-11 placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] hover:border-foreground/25 focus-visible:outline-none focus-visible:border-lav-400 focus-visible:shadow-[3px_3px_0_0_var(--lav-200)] disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn('min-h-20 w-full border border-foreground/15 bg-surface px-3 py-2 text-sm placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] hover:border-foreground/25 focus-visible:outline-none focus-visible:border-lav-400 focus-visible:shadow-[3px_3px_0_0_var(--lav-200)]', className)}
      {...props}
    />
  );
}
export { NativeSelect, Select, type SelectOption } from './select';
export function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return <label className={cn('text-[13px] font-medium text-foreground/90', className)} {...props} />;
}
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
export function Checkbox({ label, className, ...props }: React.ComponentProps<'input'> & { label?: React.ReactNode }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm', className)}>
      <input type="checkbox" className="size-4 rounded accent-[var(--primary)]" {...props} />
      {label}
    </label>
  );
}
export function Switch({ checked, onCheckedChange, label }: { checked: boolean; onCheckedChange: (v: boolean) => void; label?: React.ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onCheckedChange(!checked)}
        className={cn('relative h-5 w-9 rounded-full transition-colors', checked ? 'bg-primary' : 'bg-border')}
      >
        <span className={cn('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', checked ? 'left-4.5' : 'left-0.5')} />
      </button>
      {label}
    </label>
  );
}
export { DateInput, TimeInput } from './date-input';
