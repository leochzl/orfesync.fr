'use client';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogContent } from './ui/overlay';
import { copyText } from './copy-button';

type Result = { ok?: boolean; error?: string; url?: string } | undefined | void;

/**
 * Bouton qui appelle une Server Action : confirmation (fenêtre stylée, pas `window.confirm`), toast de résultat,
 * et lien renvoyé (invitation, réinitialisation) copié dans le presse-papiers.
 */
export function ActionButton({
  action, label, icon, confirm, confirmLabel = 'Confirmer', danger, success, variant = 'outline', size = 'sm', className,
}: {
  action: () => Promise<Result>;
  label: string;
  icon?: React.ReactNode;
  confirm?: { title: string; description?: string };
  confirmLabel?: string;
  danger?: boolean;
  success?: string;
  variant?: 'outline' | 'default' | 'ghost' | 'danger' | 'soft';
  size?: 'sm' | 'default' | 'icon-sm';
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const run = () =>
    start(async () => {
      const r = (await action()) as Result;
      setOpen(false);
      if (r?.error) toast.error(r.error, r.url ? { action: { label: 'Copier le lien', onClick: () => void copyText(r.url!) } } : undefined);
      else if (r?.url) {
        await copyText(r.url, false);
        toast.success(success ?? 'Fait', { description: 'Lien copié dans le presse-papiers.' });
      } else if (success) toast.success(success);
    });
  const btn = (
    <Button variant={variant} size={size} disabled={pending} className={className} onClick={() => (confirm ? setOpen(true) : run())} title={size === 'icon-sm' ? label : undefined} aria-label={size === 'icon-sm' ? label : undefined}>
      {pending && !open ? <Loader2 className="animate-spin" /> : icon}
      {size !== 'icon-sm' && label}
    </Button>
  );
  if (!confirm) return btn;
  return (
    <>
      {btn}
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent title={confirm.title} description={confirm.description}>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>Annuler</Button>
            <Button variant={danger ? 'danger' : 'default'} onClick={run} disabled={pending}>{pending && <Loader2 className="animate-spin" />}{confirmLabel}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
