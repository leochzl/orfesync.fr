'use client';
import { useRef, useState } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { toast } from 'sonner';
import { isReadOnlyError, notifyReadOnly } from '@/lib/read-only';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform] active:translate-x-px active:translate-y-px active:shadow-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default: 'border border-lav-800/40 bg-primary font-mono text-[13px] tracking-tight text-primary-foreground shadow-btn hover:bg-lav-800',
        outline: 'border border-foreground/15 bg-surface shadow-btn hover:border-foreground/30 hover:bg-lav-50/60',
        ghost: 'hover:bg-muted',
        soft: 'border border-lav-200 bg-primary-soft text-primary-strong hover:bg-lav-100',
        danger: 'border border-danger bg-danger text-white shadow-btn hover:bg-danger/90',
        link: 'text-primary-strong underline-offset-4 hover:underline px-0',
      },
      // Sur tactile, cibles ≥ 40–44 px (iPad, téléphone).
      size: {
        default: 'h-9 px-3.5 pointer-coarse:h-11',
        sm: 'h-8 px-2.5 text-[13px] pointer-coarse:h-11',
        lg: 'h-11 px-5 text-[15px] pointer-coarse:h-12',
        icon: 'size-9 pointer-coarse:size-11',
        'icon-sm': 'size-8 pointer-coarse:size-11',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

/**
 * `onClick` asynchrone (qui renvoie une promesse) : les clics suivants sont ignorés tant qu'elle n'est pas terminée
 * (pas de doublon au double-clic), le bouton s'atténue si l'action dure (PDF, ZIP…), et un échec s'affiche au lieu
 * de disparaître en silence.
 */
export function Button({ className, variant, size, asChild, onClick, ...props }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button';
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const handleClick = onClick && ((e: React.MouseEvent<HTMLButtonElement>) => {
    if (running.current) { e.preventDefault(); return; }
    const r = onClick(e) as unknown;
    if (!(r instanceof Promise)) return;
    running.current = true;
    const slow = setTimeout(() => setBusy(true), 250);
    const done = () => { clearTimeout(slow); running.current = false; setBusy(false); };
    r.then(done, (err: unknown) => {
      done();
      if (isReadOnlyError(err)) return notifyReadOnly();
      console.error(err);
      toast.error('L’action n’a pas abouti — réessayez');
    });
  });
  return <Comp className={cn(buttonVariants({ variant, size }), busy && 'cursor-progress opacity-60', className)} aria-busy={busy || undefined} onClick={handleClick} {...props} />;
}
export { buttonVariants };
