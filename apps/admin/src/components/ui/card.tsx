import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Mêmes primitives que l'app (apps/app/src/components/ui/card.tsx) + compléments admin (Stat, Table, KeyValue). */

export function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('min-w-0 border bg-surface shadow-sheet', className)} {...props} />;
}
export function CardHeader({ title, description, action, className, icon }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string; icon?: React.ReactNode }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-4 pb-3', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {icon && <div className="grid size-9 shrink-0 place-items-center border border-brand-200 bg-brand-50 text-brand-600 [&_svg]:size-4.5">{icon}</div>}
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

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
export function Badge({ className, tone = 'neutral', dot, ...props }: React.ComponentProps<'span'> & { tone?: Tone; dot?: boolean }) {
  const tones = {
    neutral: 'bg-muted text-muted-foreground border-border',
    primary: 'bg-primary-soft text-primary-strong border-primary/20',
    success: 'bg-success-soft text-[oklch(0.45_0.12_155)] border-success/25',
    warning: 'bg-warning-soft text-[oklch(0.5_0.12_65)] border-warning/30',
    danger: 'bg-danger-soft text-danger border-danger/20',
    info: 'bg-muted text-info border-info/20',
  } as const;
  const dots = { neutral: 'bg-muted-foreground/60', primary: 'bg-brand-600', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', info: 'bg-info' } as const;
  return (
    <span className={cn('inline-flex items-center gap-1.5 border px-1.5 py-[3px] text-[11.5px] font-medium leading-none whitespace-nowrap', tones[tone], className)} {...props}>
      {dot && <span className={cn('size-1.5 rounded-full', dots[tone])} />}
      {props.children}
    </span>
  );
}

/** Tuile chiffrée : libellé, valeur (chiffres proportionnels), variation optionnelle, aide. Cliquable si `href`. */
export function Stat({ label, value, hint, delta, icon, tone, href, className }: { label: string; value: React.ReactNode; hint?: React.ReactNode; delta?: { value: string; good: boolean } | null; icon?: React.ReactNode; tone?: 'danger' | 'warning'; href?: string; className?: string }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-foreground/80">{label}</span>
        {icon && <span className={cn('grid size-7 place-items-center border border-brand-200 bg-brand-50 text-brand-600 [&_svg]:size-3.5', tone === 'danger' && 'border-danger/25 bg-danger-soft text-danger', tone === 'warning' && 'border-warning/30 bg-warning-soft text-[oklch(0.5_0.12_65)]')}>{icon}</span>}
      </div>
      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="display text-[30px] leading-none">{value}</span>
        {delta && <span className={cn('font-mono text-[11.5px] font-medium', delta.good ? 'text-[oklch(0.45_0.12_155)]' : 'text-danger')}>{delta.value}</span>}
      </div>
      {hint && <p className="mt-1.5 text-[12px] text-muted-foreground">{hint}</p>}
      {href && <ArrowUpRight className="absolute right-2.5 bottom-2.5 size-3.5 text-muted-foreground/0 transition-colors group-hover:text-brand-600" />}
    </>
  );
  const cls = cn('group relative min-w-0 border bg-surface p-4 shadow-sheet', href && 'transition-colors hover:border-brand-200 hover:bg-brand-50/40', className);
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-4 py-12 text-center', className)}>
      {icon && <div className="mb-1 grid size-12 place-items-center border border-brand-200 bg-brand-50 text-brand-600 [&_svg]:size-5.5">{icon}</div>}
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="display text-[28px] sm:text-[34px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[13.5px] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Titre de section dans une page (mono, capitales). */
export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="eyebrow">{children}</h2>
      {action}
    </div>
  );
}

/** Puce carrée aux initiales (comme la carte utilisateur de l'app). */
export function Initials({ name, className }: { name: string; className?: string }) {
  const parts = name.trim().split(/\s+/);
  const ini = ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1]![0] ?? '' : '')).toUpperCase() || '?';
  return <span className={cn('grid size-9 shrink-0 place-items-center border border-brand-200 bg-brand-50 text-[12px] font-semibold text-brand-800', className)}>{ini}</span>;
}

/** Liste clé → valeur (fiches). */
export function KeyValue({ items, className }: { items: [React.ReactNode, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn('divide-y text-[13.5px]', className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="flex items-start justify-between gap-4 py-2">
          <dt className="shrink-0 text-muted-foreground">{k}</dt>
          <dd className="min-w-0 text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Onglets-filtres en liens (état dans l'URL). */
export function FilterTabs({ items, active }: { items: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto border-b [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((i) => (
        <Link
          key={i.key}
          href={i.href}
          scroll={false}
          className={cn('-mb-px flex shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-[13.5px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground', i.key === active && 'border-brand-600 text-foreground')}
        >
          {i.label}
          {i.count !== undefined && <span className={cn('min-w-5 bg-muted px-1.5 py-0.5 text-center font-mono text-[10.5px] text-muted-foreground', i.key === active && 'bg-brand-100 text-brand-800')}>{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function Progress({ value, className, tone = 'primary' }: { value: number; className?: string; tone?: 'primary' | 'warning' | 'danger' | 'success' }) {
  const c = { primary: 'bg-primary', warning: 'bg-warning', danger: 'bg-danger', success: 'bg-success' }[tone];
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-brand-50', className)}>
      <div className={cn('h-full rounded-full transition-all', c)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}
