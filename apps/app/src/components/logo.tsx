import { cn } from '@/lib/utils';

/** Marque OrfèSync (provisoire) : anneau au trait formant un « O », petite pierre sertie. */
export function LogoMark({ className, color = 'var(--lav-600)' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} fill="none" shapeRendering="geometricPrecision" aria-hidden>
      <circle cx="16" cy="18" r="10" stroke={color} strokeWidth="2.2" />
      <circle cx="16" cy="18" r="6.2" stroke={color} strokeWidth="1.2" opacity="0.5" />
      <path d="M12.5 7.2 16 3.5l3.5 3.7L16 9.6Z" fill={color} />
    </svg>
  );
}

/** Logo complet : marque + logotype. */
export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark color={dark ? '#fff' : 'var(--lav-600)'} />
      <span className={cn('text-[19px] font-semibold tracking-[-0.03em]', dark ? 'text-white' : 'text-foreground')}>
        Orfè<span className={dark ? 'text-lav-200' : 'text-lav-600'}>Sync</span>
      </span>
    </span>
  );
}
