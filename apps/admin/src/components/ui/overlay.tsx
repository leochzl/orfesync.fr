'use client';
import { Dialog as D, DropdownMenu as DM, Tabs as T, Popover as P } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
export function DialogContent({ title, description, children, className, wide }: { title: string; description?: string; children: React.ReactNode; className?: string; wide?: boolean }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      {/* Téléphone : feuille ancrée en bas, pleine largeur. ≥ 640 px : fenêtre centrée. */}
      <D.Content
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] w-full overflow-y-auto overscroll-contain border-t bg-surface px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-pop data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-4 data-[state=open]:fade-in-0',
          'sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90dvh] sm:w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:p-6 sm:data-[state=open]:zoom-in-95 sm:data-[state=open]:slide-in-from-bottom-0',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
          className,
        )}
      >
        <div aria-hidden className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-border sm:hidden" />
        <div className="mb-4 pr-6">
          <D.Title className="display text-[20px] sm:text-[22px]">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-sm text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
        </div>
        {children}
        <D.Close className="absolute right-2 top-3 grid size-10 place-items-center rounded-md text-muted-foreground hover:bg-muted sm:right-3 sm:top-3 sm:size-8" aria-label="Fermer">
          <X className="size-4" />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}

export function SheetContent({ title, description, children, className }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/25 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <D.Content className={cn('fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-surface pt-[env(safe-area-inset-top)] shadow-pop data-[state=open]:animate-in data-[state=open]:slide-in-from-right sm:border-l md:max-w-2xl lg:max-w-xl', className)}>
        <div className="flex items-start justify-between gap-3 border-b px-4 py-3 sm:px-6 sm:py-4">
          <div>
            <D.Title className="text-[17px] font-semibold">{title}</D.Title>
            <D.Description className={description ? 'mt-0.5 text-sm text-muted-foreground' : 'sr-only'}>{description ?? title}</D.Description>
          </div>
          <D.Close className="-mr-2 grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted sm:size-8" aria-label="Fermer">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-5">{children}</div>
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
        '-mb-px shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 pointer-coarse:py-3 text-[13.5px] font-medium text-muted-foreground hover:text-foreground data-[state=active]:border-brand-600 data-[state=active]:text-brand-600 data-[state=active]:text-foreground cursor-pointer',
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
  return <DM.Item className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 pointer-coarse:py-2.5 text-sm outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-800 [&_svg]:size-4 [&_svg]:text-muted-foreground', className)} {...p} />;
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
