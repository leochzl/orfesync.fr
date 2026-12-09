import { cn } from '@/lib/utils';

/**
 * Marque OrfèSync (provisoire) : monogramme au trait, un anneau formant le « O » surmonté d'une pierre.
 * Couleur courante (`currentColor`) : la couleur vient du parent.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0 text-brand-600', className)} fill="none" shapeRendering="geometricPrecision" aria-hidden>
      <circle cx="16" cy="18.5" r="9" stroke="currentColor" strokeWidth="2" />
      <path d="M16 3.5 19.5 7 16 10.5 12.5 7Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    </svg>
  );
}

/** Logo complet : marque + logotype. */
export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className={dark ? 'text-white' : 'text-brand-600'} />
      <span className={cn('text-[19px] font-semibold tracking-[-0.03em]', dark ? 'text-white' : 'text-foreground')}>
        Orfè<span className={dark ? 'text-gold' : 'text-brand-600'}>Sync</span>
      </span>
    </span>
  );
}
