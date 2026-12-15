'use client';
import { Dialog as D, DropdownMenu as DM, Tabs as T, Popover as P } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
/**
 * Fenêtre : en-tête fixe (titre + croix), corps qui défile seul, pied d'actions collé en bas.
 * Pied : marquer le conteneur des boutons avec `data-slot="dialog-footer"` (ou utiliser <DialogFooter>) —
 * il reste visible en bas pendant le défilement, quelle que soit sa profondeur dans le corps.
 * Téléphone : feuille ancrée en bas, pleine largeur. ≥ 640 px : fenêtre centrée.
 */
export function DialogContent({ title, description, children, className, wide }: { title: string; description?: string; children: React.ReactNode; className?: string; wide?: boolean }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-[oklch(0.25_0.05_282/0.32)] backdrop-blur-[3px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <D.Content
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] w-full flex-col overflow-hidden border-t bg-surface shadow-pop outline-none',
          'data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-6 data-[state=open]:fade-in-0 data-[state=open]:duration-200',
          'sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[min(88dvh,920px)] sm:w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:data-[state=open]:zoom-in-[0.97] sm:data-[state=open]:slide-in-from-bottom-2',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
          className,
        )}
      >
        <header className="relative shrink-0 border-b bg-surface px-4 pt-2.5 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4">
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden" />
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <D.Title className="display text-[19px] sm:text-[22px]">{title}</D.Title>
              {description ? <D.Description className="mt-1 text-[13.5px] leading-snug text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="-mr-2 -mt-1 grid size-10 shrink-0 cursor-pointer place-items-center text-muted-foreground transition-colors hover:bg-lav-50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-lav-600 sm:-mr-3 sm:size-9 pointer-coarse:size-11" aria-label="Fermer">
              <X className="size-[18px]" />
            </D.Close>
          </div>
        </header>
        <div data-slot="dialog-body" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </D.Content>
    </D.Portal>
  );
}

/** Pied d'actions collé en bas d'une fenêtre ou d'un panneau. */
export function DialogFooter({ className, ...p }: React.ComponentProps<'div'>) {
  return <div data-slot="dialog-footer" className={cn('flex flex-wrap items-center justify-end gap-2', className)} {...p} />;
}

export function SheetContent({ title, description, children, className }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-[oklch(0.25_0.05_282/0.25)] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <D.Content className={cn('fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-surface pt-[env(safe-area-inset-top)] shadow-pop outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right sm:border-l md:max-w-2xl lg:max-w-xl', className)}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <D.Title className="text-[17px] font-semibold">{title}</D.Title>
            <D.Description className={description ? 'mt-0.5 text-sm text-muted-foreground' : 'sr-only'}>{description ?? title}</D.Description>
          </div>
          <D.Close className="-mr-2 grid size-10 shrink-0 cursor-pointer place-items-center text-muted-foreground transition-colors hover:bg-lav-50 hover:text-foreground sm:size-8 pointer-coarse:size-11" aria-label="Fermer">
            <X className="size-4" />
          </D.Close>
        </div>
        <div data-slot="dialog-body" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </D.Content>
    </D.Portal>
  );
}

export const Tabs = T.Root;
export function TabsList({ className, ...p }: React.ComponentProps<typeof T.List>) {
  return <T.List className={cn('inline-flex w-full items-center gap-1 overflow-x-auto overscroll-x-contain border-b [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)} {...p} />;
}
export function TabsTrigger({ className, ...p }: React.ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        '-mb-px shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 pointer-coarse:py-3 text-[13.5px] font-medium text-muted-foreground hover:text-foreground data-[state=active]:border-lav-600 data-[state=active]:text-lav-600 data-[state=active]:text-foreground cursor-pointer',
        className,
      )}
      {...p}
    />
  );
}
export const TabsContent = T.Content;

export const Menu = DM.Root;
export const MenuTrigger = DM.Trigger;
export function MenuContent({ className, align = 'end', ...p }: React.ComponentProps<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content align={align} sideOffset={6} className={cn('z-50 min-w-48 border bg-surface p-1 shadow-pop data-[state=open]:animate-in data-[state=open]:fade-in-0', className)} {...p} />
    </DM.Portal>
  );
}
export function MenuItem({ className, ...p }: React.ComponentProps<typeof DM.Item>) {
  return <DM.Item className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 pointer-coarse:py-2.5 text-sm outline-none data-[highlighted]:bg-lav-50 data-[highlighted]:text-lav-800 [&_svg]:size-4 [&_svg]:text-muted-foreground', className)} {...p} />;
}
export const MenuSeparator = () => <DM.Separator className="my-1 h-px bg-border" />;
export const MenuLabel = ({ children }: { children: React.ReactNode }) => <DM.Label className="px-2.5 py-1 text-xs font-medium text-muted-foreground">{children}</DM.Label>;

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export function PopoverContent({ className, ...p }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content sideOffset={6} className={cn('z-50 border bg-surface p-3 shadow-pop', className)} {...p} />
    </P.Portal>
  );
}
