import { cn } from '@/lib';

/** Tracés du monogramme (grille de 32) : un anneau qui forme le « O », surmonté d'une pierre en losange. */
export const MARK_RING = { cx: 16, cy: 19.5, r: 9.5 };
export const MARK_STONE = 'M16 3L19.5 6.75L16 10.5L12.5 6.75Z';

/** Marque OrfèSync (provisoire) : monogramme au trait, une bague vue de face. */
export function LogoMark({ className, color = 'var(--garnet-600)' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} fill="none" shapeRendering="geometricPrecision" aria-hidden>
      <circle {...MARK_RING} stroke={color} strokeWidth="2" />
      <path d={MARK_STONE} stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** Logo complet : marque + logotype. */
export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="size-8" color={dark ? '#fff' : 'var(--garnet-600)'} />
      <span className={cn('text-[19px] font-semibold tracking-[-0.03em]', dark ? 'text-white' : 'text-ink')}>
        Orfè<span className={dark ? 'text-garnet-200' : 'text-garnet-600'}>Sync</span>
      </span>
    </span>
  );
}
