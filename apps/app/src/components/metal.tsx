'use client';
import { useEffect, useState } from 'react';
import { FINENESS_PRESETS, finenessLabel, formatGrams, parseEurosToCents, parseGramsToMg, type Fineness, type Metal } from '@orfesync/metals';
import { Input } from './ui/input';
import { NativeSelect } from './ui/input';
import { cn } from '@/lib/utils';

/** Poids saisi en grammes (virgule, 2 décimales), stocké en milligrammes entiers. */
export function WeightInput({ valueMg, onChangeMg, className, placeholder = '0,00', ...rest }: { valueMg: number | undefined; onChangeMg: (mg: number | undefined) => void; className?: string; placeholder?: string; id?: string; required?: boolean; disabled?: boolean; autoFocus?: boolean }) {
  const fmt = (mg?: number) => (mg === undefined ? '' : formatGrams(mg).replace(/\s?g$/, '').replace(/ | /g, ''));
  const [text, setText] = useState(fmt(valueMg));
  useEffect(() => {
    if (parseGramsToMg(text) !== valueMg) setText(fmt(valueMg));
  }, [valueMg]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={cn('relative', className)}>
      <Input {...rest} inputMode="decimal" placeholder={placeholder} className="pr-7 text-right font-mono tabular-nums" value={text}
        onChange={(e) => { setText(e.target.value); onChangeMg(e.target.value.trim() ? (parseGramsToMg(e.target.value) ?? undefined) : undefined); }} />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 grid place-items-center text-xs text-muted-foreground">g</span>
    </div>
  );
}

/** Montant saisi en euros, stocké en centimes entiers. */
export function MoneyInput({ valueCents, onChangeCents, className, placeholder = '0,00', ...rest }: { valueCents: number | undefined; onChangeCents: (c: number | undefined) => void; className?: string; placeholder?: string; id?: string; required?: boolean; disabled?: boolean }) {
  const fmt = (c?: number) => (c === undefined ? '' : (c / 100).toFixed(2).replace('.', ','));
  const [text, setText] = useState(fmt(valueCents));
  useEffect(() => {
    if (parseEurosToCents(text) !== valueCents) setText(fmt(valueCents));
  }, [valueCents]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={cn('relative', className)}>
      <Input {...rest} inputMode="decimal" placeholder={placeholder} className="pr-7 text-right font-mono tabular-nums" value={text}
        onChange={(e) => { setText(e.target.value); onChangeCents(e.target.value.trim() ? (parseEurosToCents(e.target.value) ?? undefined) : undefined); }} />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 grid place-items-center text-xs text-muted-foreground">€</span>
    </div>
  );
}

const METALS: [Metal, string][] = [['ag', 'Argent'], ['au', 'Or'], ['pt', 'Platine'], ['pd', 'Palladium'], ['brass', 'Laiton'], ['copper', 'Cuivre'], ['steel', 'Acier'], ['other', 'Autre']];

export function MetalSelect({ value, onChange }: { value: Metal | undefined; onChange: (m: Metal) => void }) {
  return (
    <NativeSelect value={value ?? ''} onChange={(e) => onChange(e.target.value as Metal)} placeholder="Métal">
      {METALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </NativeSelect>
  );
}

/** Titre (‰) : valeurs usuelles du métal + « autre » en saisie libre. */
export function FinenessSelect({ metal, value, onChange }: { metal: Metal | undefined; value: Fineness | undefined; onChange: (f: Fineness | undefined) => void }) {
  const presets = metal ? FINENESS_PRESETS[metal] : [];
  const [other, setOther] = useState(value !== undefined && !presets.includes(value));
  if (!presets.length) return <Input disabled placeholder="—" />;
  if (other)
    return <Input inputMode="numeric" placeholder="‰" value={value ?? ''} onChange={(e) => onChange(Number(e.target.value) || undefined)} onBlur={() => value === undefined && setOther(false)} />;
  return (
    <NativeSelect value={value ?? ''} onChange={(e) => (e.target.value === 'other' ? setOther(true) : onChange(Number(e.target.value)))} placeholder="Titre">
      {presets.map((f) => <option key={f} value={f}>{f} ‰</option>)}
      <option value="other">Autre…</option>
    </NativeSelect>
  );
}

const DOT: Partial<Record<Metal, string>> = { au: 'bg-gold', ag: 'bg-silver', pt: 'bg-silver', pd: 'bg-silver' };
const SHORT: Record<Metal, string> = { au: 'Au', ag: 'Ag', pt: 'Pt', pd: 'Pd', brass: 'Laiton', copper: 'Cu', steel: 'Acier', other: 'Autre' };

/** Pastille de métal + titre : « ● Ag 925 ». */
export function MetalBadge({ metal, fineness, className }: { metal?: Metal; fineness?: Fineness; className?: string }) {
  if (!metal) return null;
  return (
    <span title={finenessLabel(metal, fineness)} className={cn('inline-flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[11.5px] tabular-nums', className)}>
      <span className={cn('size-2 rounded-full', DOT[metal] ?? 'bg-border')} />
      {SHORT[metal]}{fineness ? ` ${fineness}` : ''}
    </span>
  );
}

const TONE = {
  neutral: 'border-border bg-muted text-foreground/80',
  primary: 'border-lav-200 bg-lav-50 text-lav-800',
  success: 'border-success/30 bg-success-soft text-success',
  warning: 'border-warning/40 bg-warning-soft text-foreground',
  danger: 'border-danger/30 bg-danger-soft text-danger',
} as const;

/** Statut (pièce, dépôt, facture, commande…). */
export function StatusPill({ tone = 'neutral', children, className }: { tone?: keyof typeof TONE; children: React.ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center border px-2 py-0.5 text-[12px] font-medium', TONE[tone], className)}>{children}</span>;
}

/** Poids affiché « 12,40 g ». */
export const Grams = ({ mg, className }: { mg?: number; className?: string }) => <span className={cn('font-mono tabular-nums', className)}>{mg === undefined ? '—' : formatGrams(mg)}</span>;
