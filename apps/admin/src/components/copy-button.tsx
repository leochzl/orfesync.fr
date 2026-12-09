'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

export async function copyText(text: string, notify = true) {
  try {
    await navigator.clipboard.writeText(text);
    if (notify) toast.success('Copié dans le presse-papiers');
    return true;
  } catch {
    if (notify) toast.error('Copie impossible : sélectionnez le texte');
    return false;
  }
}

/** Champ en lecture seule + bouton copier (liens d'invitation, de réinitialisation). */
export function CopyField({ value, className }: { value: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className={cn('flex items-stretch border border-foreground/15 bg-brand-50/50', className)}>
      <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[12px] outline-none" />
      <button
        type="button"
        onClick={async () => { if (await copyText(value, false)) { setDone(true); setTimeout(() => setDone(false), 1600); } }}
        className="flex shrink-0 items-center gap-1.5 border-l border-foreground/15 bg-surface px-3 font-mono text-[12px] hover:bg-brand-50"
      >
        {done ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />} {done ? 'Copié' : 'Copier'}
      </button>
    </div>
  );
}
