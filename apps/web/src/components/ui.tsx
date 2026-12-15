import Link from 'next/link';
import { ArrowRight } from '@/components/icons';
import { cn } from '@/lib';
import { Draw } from '@/components/draw';
import { SplitHeading } from '@/components/motion/split-heading';

export type Variant = 'primary' | 'ghost' | 'light';

/** Classes du bouton CTA (partagées avec ScrollLink). */
export const ctaClass = (variant: Variant, className?: string) => cn('group inline-flex h-11 items-center gap-3 border pr-4 pl-1 font-mono text-[13px] tracking-tight shadow-[3px_3px_0_-1px_oklch(0.36_0.12_20/0.12)] transition-colors', {
  primary: 'border-garnet-800/40 bg-garnet-600 text-white hover:bg-garnet-800',
  ghost: 'border-ink/15 bg-white text-ink hover:border-ink/30',
  light: 'border-white bg-white text-ink hover:bg-garnet-50',
}[variant], className);

/** Contenu du CTA : carré-icône + libellé qui « roule ». */
export function CtaInner({ variant, icon, children }: { variant: Variant; icon?: React.ReactNode; children: React.ReactNode }) {
  const sq = { primary: 'bg-white/15 text-white', ghost: 'bg-garnet-600 text-white', light: 'bg-garnet-600 text-white' }[variant];
  return (
    <>
      <span className={cn('grid size-8 place-items-center', sq)}>{icon ?? <ArrowRight className="size-4 transition-transform duration-500 group-hover:translate-x-0.5" strokeWidth={1.5} />}</span>
      <span className="roll"><span>{children}</span><span aria-hidden>{children}</span></span>
    </>
  );
}

/** Bouton illoca : carré-icône coloré + libellé mono qui « roule » au survol. */
export function CTA({ href, children, variant = 'primary', className, icon }: { href: string; children: React.ReactNode; variant?: Variant; className?: string; icon?: React.ReactNode }) {
  const Tag = href.startsWith('http') ? 'a' : Link;
  return <Tag href={href} className={ctaClass(variant, className)}><CtaInner variant={variant} icon={icon}>{children}</CtaInner></Tag>;
}

/** Annotation manuscrite (remplace l'ancien « eyebrow ») : légère rotation + soulignement dessiné. */
export function Note({ children, className, dark, rotate = -3, num }: { children: React.ReactNode; className?: string; dark?: boolean; rotate?: number; num?: number }) {
  return (
    <span className={cn('hand inline-flex items-center gap-2 text-[22px]', dark ? 'text-white/80' : 'text-muted', className)} style={{ transform: `rotate(${rotate}deg)`, transformOrigin: 'left center' }}>
      {num !== undefined && <span className={cn('grid size-6 place-items-center rounded-full border text-[15px]', dark ? 'border-white/60' : 'border-current')}>{num}</span>}
      <span className="relative">
        {children}
        <Draw className="absolute -bottom-1.5 left-0 h-2 w-full" d="M2 6 C 40 2, 90 9, 140 4 S 200 6, 198 3" />
      </span>
    </span>
  );
}
/** Compat : anciens usages. */
export const Eyebrow = ({ children, className, dark }: { children: React.ReactNode; className?: string; dark?: boolean }) => <Note className={className} dark={dark}>{children}</Note>;

/** Section alignée sur la grille. `narrow` : contenu sur 8 colonnes centrées (textes longs). */
export function Section({ children, className, id, narrow }: { children: React.ReactNode; className?: string; id?: string; narrow?: boolean }) {
  return (
    <section id={id} className={cn('wrap py-20 lg:py-28', className)}>
      {narrow ? <div className="lg:mx-[calc(var(--colw)*2)] md:mx-[var(--colw)]">{children}</div> : children}
    </section>
  );
}

export function H2({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h2 className={cn('display text-[42px] sm:text-[64px]', className)}>{children}</h2>;
}

/** En-tête de page : aligné à gauche sur la première ligne de la grille. */
export function PageHero({ eyebrow, title, intro, aside }: { eyebrow: string; title: React.ReactNode; intro: React.ReactNode; aside?: string }) {
  return (
    <section className="wrap relative pt-36 pb-16 lg:pt-48 lg:pb-24">
      <Note rotate={-3}>{eyebrow}</Note>
      <SplitHeading as="h1" onLoad delay={0.1} className="display mt-6 text-[48px] sm:text-[80px] lg:w-[calc(var(--colw)*10)] lg:text-[104px]">{title}</SplitHeading>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-6">
        <p className="text-[18px] leading-relaxed text-ink/65 lg:w-[calc(var(--colw)*6)]">{intro}</p>
        {aside && <span className="hand rotate-[3deg] text-[26px] text-garnet-600">→ {aside}</span>}
      </div>
    </section>
  );
}
