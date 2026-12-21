'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import type { SiteStatus } from '@orfesync/site-kit';
import { Badge } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SiteApiError } from '@/lib/site-api';

export const STATUS_LABEL: Record<SiteStatus, [string, 'neutral' | 'success' | 'warning']> = {
  draft: ['En préparation', 'neutral'],
  live: ['En ligne', 'success'],
  paused: ['Hors ligne', 'warning'],
};

export function SiteStatusBadge({ status }: { status: SiteStatus }) {
  const [label, tone] = STATUS_LABEL[status] ?? STATUS_LABEL.draft;
  return <Badge tone={tone}>{label}</Badge>;
}

/** Action réseau avec état « en cours » et message d'erreur en toast. */
export function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async <T,>(key: string, fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(key);
    try {
      return await fn();
    } catch (e) {
      toast.error(e instanceof SiteApiError || e instanceof Error ? e.message : 'Une erreur est survenue.');
      return undefined;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

const eurInput = (cents: number | undefined) => (cents === undefined ? '' : (cents / 100).toFixed(2).replace(/\.00$/, '').replace('.', ','));

/** Montant en euros saisi au clavier, gardé en centimes. Vide = non renseigné. */
export function EuroInput({ value, onChange, placeholder, id }: { value: number | undefined; onChange: (cents: number | undefined) => void; placeholder?: string; id?: string }) {
  const [text, setText] = useState(eurInput(value));
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setText(eurInput(value)); }
  return (
    <div className="relative">
      <Input id={id} inputMode="decimal" className="pr-7 text-right font-mono" placeholder={placeholder} value={text}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d,.]/g, '');
          setText(t);
          const n = t.trim() ? Math.round(Number(t.replace(',', '.')) * 100) : undefined;
          const v = n === undefined || Number.isFinite(n) ? n : undefined;
          setLast(v);
          onChange(v);
        }} />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 grid place-items-center text-[13px] text-muted-foreground">€</span>
    </div>
  );
}

/** Aide du texte riche simple (site-kit `RichText`). */
export const RICH_HINT = 'Ligne vide = nouveau paragraphe · « ## » en début de ligne = intertitre · « - » = liste.';
