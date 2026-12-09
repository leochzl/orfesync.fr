import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform] active:translate-x-px active:translate-y-px active:shadow-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default: 'border border-brand-800/40 bg-primary font-mono text-[13px] tracking-tight text-primary-foreground shadow-btn hover:bg-brand-800',
        outline: 'border border-foreground/15 bg-surface shadow-btn hover:border-foreground/30 hover:bg-brand-50/60',
        ghost: 'hover:bg-muted',
        soft: 'border border-brand-200 bg-primary-soft text-primary-strong hover:bg-brand-100',
        danger: 'border border-danger bg-danger text-white shadow-btn hover:bg-danger/90',
        link: 'text-primary-strong underline-offset-4 hover:underline px-0',
      },
      // Sur tactile, cibles ≥ 40–44 px (iPad, téléphone).
      size: {
        default: 'h-9 px-3.5 pointer-coarse:h-11',
        sm: 'h-8 px-2.5 text-[13px] pointer-coarse:h-10',
        lg: 'h-11 px-5 text-[15px] pointer-coarse:h-12',
        icon: 'size-9 pointer-coarse:size-11',
        'icon-sm': 'size-8 pointer-coarse:size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({ className, variant, size, asChild, ...props }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button';
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
export { buttonVariants };
