'use client';
import { useRef, useState } from 'react';
import { Camera, ScanLine } from 'lucide-react';
import { ScanView } from '@/components/scan-view';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Référence lue d'un QR d'étiquette (`ofs:p:{ref}`) ou saisie au clavier / à la douchette. */
export const parseScan = (raw: string) => raw.trim().replace(/^ofs:p:/i, '').trim();

/**
 * Saisie de références (douchette, clavier ou collage de plusieurs références séparées par des espaces / virgules).
 * Le bouton caméra ouvre le lecteur de QR (`ScanView`) : chaque étiquette lue est ajoutée.
 */
export function RefInput({ onRefs, placeholder = 'Référence ou scan (Entrée)', className, autoFocus }: { onRefs: (refs: string[]) => void; placeholder?: string; className?: string; autoFocus?: boolean }) {
  const [v, setV] = useState('');
  const [cam, setCam] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const submit = () => {
    const refs = v.split(/[\s,;]+/).map(parseScan).filter(Boolean);
    if (refs.length) onRefs(refs);
    setV('');
    ref.current?.focus();
  };
  return (
    <div className={cn('space-y-2', className)}>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="relative flex-1">
        <ScanLine className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input ref={ref} value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className="pl-8 font-mono" autoFocus={autoFocus} autoCapitalize="characters" autoComplete="off" enterKeyHint="done" />
      </div>
      <Button type="button" variant="outline" aria-label="Scanner avec la caméra" aria-pressed={cam} onClick={() => setCam((c) => !c)}><Camera /></Button>
      <Button type="submit" variant="outline">Ajouter</Button>
    </form>
    {cam && (
      <ScanView className="aspect-video w-full max-w-md" onCode={(t) => { const r = parseScan(t); if (r) onRefs([r]); }} />
    )}
    </div>
  );
}
