'use client';
/**
 * Confirmation maison (remplace `window.confirm`, docs/13_ERGONOMIE.md) :
 *   if (!(await confirmDialog({ title: 'Supprimer ce client ?', description: '…', confirmLabel: 'Supprimer', danger: true }))) return;
 * Une seule fenêtre à la fois, montée une fois dans `app/layout.tsx` (<ConfirmHost />).
 * Pour une suppression simple, préférer l'annulation après coup (`removeWithUndo`) à une question.
 * `typed` : mot à recopier pour les actions irréversibles (ex. « EFFACER »).
 */
import { useEffect, useState } from 'react';
import { Dialog, DialogContent } from './overlay';
import { Button } from './button';
import { Input } from './input';

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  typed?: string;
}
type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };
let push: ((p: Pending) => void) | null = null;

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // Hôte absent (tests, page hors layout) : on retombe sur la confirmation du navigateur.
    if (!push) return resolve(typeof window !== 'undefined' ? window.confirm([opts.title, opts.description].filter(Boolean).join('\n\n')) : false);
    push({ ...opts, resolve });
  });
}

export function ConfirmHost() {
  const [p, setP] = useState<Pending | null>(null);
  const [text, setText] = useState('');
  useEffect(() => {
    push = (next) => { setText(''); setP(next); };
    return () => { push = null; };
  }, []);
  const close = (ok: boolean) => { p?.resolve(ok); setP(null); };
  const blocked = !!p?.typed && text.trim().toUpperCase() !== p.typed.toUpperCase();
  return (
    <Dialog open={!!p} onOpenChange={(o) => { if (!o) close(false); }}>
      {p && (
        <DialogContent title={p.title} description={p.description}>
          <form className="p-4 sm:p-6" onSubmit={(e) => { e.preventDefault(); if (!blocked) close(true); }}>
            {p.typed && (
              <label className="block text-[13.5px]">
                Tapez <b className="font-mono">{p.typed}</b> pour confirmer
                <Input autoFocus className="mt-1.5" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
              </label>
            )}
            <div data-slot="dialog-footer" className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => close(false)}>{p.cancelLabel ?? 'Annuler'}</Button>
              <Button type="submit" autoFocus={!p.typed} variant={p.danger ? 'danger' : 'default'} disabled={blocked}>{p.confirmLabel ?? 'Confirmer'}</Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}
