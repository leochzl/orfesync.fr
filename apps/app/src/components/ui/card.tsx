import { cn } from '@/lib/utils';

export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('border bg-surface shadow-sheet', className)} {...props} />;
}
export function CardHeader({ title, description, action, className, icon }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-4 pb-3 max-sm:flex-wrap', className)}>
      <div className="flex items-start gap-3 min-w-0">
        {icon && <div className="grid size-9 shrink-0 place-items-center border border-lav-200 bg-lav-50 text-lav-600 [&_svg]:size-4.5">{icon}</div>}
        <div className="min-w-0">
          <h3 className="text-[15.5px] font-semibold leading-tight tracking-[-0.01em]">{title}</h3>
          {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
export function CardBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('px-5 pb-5', className)} {...props} />;
}

export function Badge({ className, tone = 'neutral', ...props }: React.ComponentProps<'span'> & { tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' }) {
  const tones = {
    neutral: 'bg-muted text-muted-foreground border-border',
    primary: 'bg-primary-soft text-primary-strong border-primary/20',
    success: 'bg-success-soft text-success border-success/20',
    warning: 'bg-warning-soft text-[oklch(0.5_0.12_65)] border-warning/30',
    danger: 'bg-danger-soft text-danger border-danger/20',
    info: 'bg-muted text-info border-info/20',
  } as const;
  return <span className={cn('inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11.5px] font-medium leading-none whitespace-nowrap', tones[tone], className)} {...props} />;
}

export function KpiCard({ icon, label, value, delta, hint, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; delta?: { value: string; positive: boolean }; hint?: string; tone?: 'danger' }) {
  return (
    <Card className="@container min-w-0 p-3 sm:p-4">
      <div className="flex items-center gap-2.5">
        <div className={cn('grid size-9 shrink-0 place-items-center border border-lav-200 bg-lav-50 text-lav-600 [&_svg]:size-4.5', tone === 'danger' && 'border-danger/25 bg-danger-soft text-danger')}>{icon}</div>
        <span className="min-w-0 text-[13.5px] font-medium leading-tight">{label}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        {/* Taille selon la largeur de la carte (téléphone : deux cartes dans ~330 px ; iPad : quatre dans ~700 px) : le montant doit tenir sur une ligne */}
        <span className="display min-w-0 text-[22px] tabular leading-none [overflow-wrap:anywhere] @[11rem]:text-[26px] @[14rem]:text-[30px]">{value}</span>
        {delta && <Badge tone={delta.positive ? 'success' : 'danger'}>{delta.positive ? '▲' : '▼'} {delta.value}</Badge>}
      </div>
      {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      {icon && <div className="mb-1 grid size-12 place-items-center border border-lav-200 bg-lav-50 text-lav-600 [&_svg]:size-5.5">{icon}</div>}
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="display text-[28px] break-words sm:text-[34px]">{title}</h1>
        {description && <p className="mt-0.5 text-[13.5px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Progress({ value, className, tone = 'primary' }: { value: number; className?: string; tone?: 'primary' | 'warning' | 'danger' }) {
  const c = { primary: 'bg-primary', warning: 'bg-warning', danger: 'bg-danger' }[tone];
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div className={cn('h-full rounded-full transition-all', c)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Avatar({ label, color, className }: { label: string; color?: string; className?: string }) {
  return (
    <div className={cn('grid size-9 shrink-0 place-items-center rounded-full text-[12.5px] font-semibold text-white', className)} style={{ background: color ?? 'var(--primary)' }}>
      {label}
    </div>
  );
}
