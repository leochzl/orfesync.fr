'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Field, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

/**
 * Confirmation d'une correction (contre-mouvement, contre-écriture, annulation) : aperçu + motif obligatoire.
 * Rien n'est effacé : l'original et sa correction restent visibles au journal et au livre.
 */
export function ReasonDialog({ open, onOpenChange, title, description, preview, confirmLabel = 'Corriger', onConfirm }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  preview?: React.ReactNode;
  confirmLabel?: string;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  useEffect(() => { if (open) setReason(''); }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description}>
        {preview && <div className="mb-4 border bg-muted/40 p-3 text-[13.5px]">{preview}</div>}
        <Field label="Motif" hint="Gardé au journal : « erreur de pesée », « mauvais titre »…">
          <Textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        </Field>
        <DialogFooter className="mt-5">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Retour</Button>
          <Button variant="danger" disabled={!reason.trim()} onClick={async () => {
            try {
              await onConfirm(reason.trim());
              onOpenChange(false);
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
