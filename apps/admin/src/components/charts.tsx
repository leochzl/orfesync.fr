import { cn, num, pct } from '@/lib/utils';

/*
 * Graphiques du tableau de bord — HTML/CSS rendus côté serveur (aucun JS), nets à toutes les tailles.
 * Règles (skill dataviz) : barres ≤ 24 px, bout arrondi côté donnée, carré à la base, 2 px d'écart,
 * grille fine et discrète, légende dès 2 séries, texte jamais dans la couleur de la série,
 * info-bulle au survol + tableau des valeurs pour l'accessibilité.
 * Couleurs : grenat #86262e (primaire OrfèSync, oklch(0.42 0.13 20)), sarcelle #009688 (contraste avec le grenat).
 */
export const SERIES = ['#86262e', '#009688'] as const;

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].find((s) => (s * pow * 4) >= v)! * pow;
  return step * 4;
}

export function Legend({ items }: { items: { label: string; color: string; value?: React.ReactNode }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px]" style={{ background: i.color }} />
          {i.label}
          {i.value !== undefined && <span className="font-mono text-foreground">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Colonnes groupées par période (ex. semaines). Une seule échelle. */
export function ColumnChart({ data, series, height = 180, caption }: {
  data: { label: string; long: string; values: number[] }[];
  series: { label: string; color: string }[];
  height?: number;
  caption: string;
}) {
  const max = niceMax(Math.max(1, ...data.flatMap((d) => d.values)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  return (
    <figure>
      <Legend items={series.map((s, i) => ({ ...s, value: num(data.reduce((a, d) => a + (d.values[i] ?? 0), 0)) }))} />
      <div className="mt-4 flex gap-2">
        {/* Axe Y */}
        <div className="relative w-6 shrink-0 font-mono text-[10.5px] text-muted-foreground" style={{ height }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 tabular" style={{ top: `${100 - (t / max) * 100}%` }}>{t}</span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          {/* Grille */}
          <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height }}>
            {ticks.map((t) => <div key={t} className={cn('absolute inset-x-0 h-px', t === 0 ? 'bg-foreground/20' : 'bg-border/70')} style={{ top: `${100 - (t / max) * 100}%` }} />)}
          </div>
          <div className="relative flex items-end justify-between gap-1" style={{ height }} role="img" aria-label={caption}>
            {data.map((d) => (
              <div key={d.long} className="group relative flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] hover:bg-brand-50/70" tabIndex={0}>
                {d.values.map((v, i) => (
                  <div key={i} className="w-full max-w-[12px] rounded-t-[3px] transition-opacity" style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 0, background: series[i]!.color }} />
                ))}
                {/* Info-bulle */}
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 border bg-surface px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-pop group-hover:block group-focus:block">
                  <p className="font-medium">{d.long}</p>
                  {series.map((s, i) => (
                    <p key={s.label} className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-[2px]" style={{ background: s.color }} />{s.label} <span className="ml-auto pl-3 font-mono text-foreground">{d.values[i]}</span></p>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between gap-1">
            {data.map((d, i) => <span key={d.long} className={cn('min-w-0 flex-1 overflow-visible text-center font-mono text-[10px] whitespace-nowrap text-muted-foreground', i % 2 === 1 && 'max-sm:invisible')}>{d.label}</span>)}
          </div>
        </div>
      </div>
      <DataTable caption={caption} head={['Période', ...series.map((s) => s.label)]} rows={data.map((d) => [d.long, ...d.values.map(String)])} />
    </figure>
  );
}

/** Entonnoir : barres horizontales (une série), valeur au bout, taux par rapport à l'étape précédente. */
export function Funnel({ steps, caption }: { steps: { label: string; value: number; hint?: string }[]; caption: string }) {
  const max = Math.max(1, steps[0]?.value ?? 1, ...steps.map((s) => s.value));
  return (
    <figure>
      <ol className="space-y-3" aria-label={caption}>
        {steps.map((s, i) => {
          const prev = i > 0 ? steps[i - 1]!.value : null;
          return (
            <li key={s.label}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                <span className="truncate">{s.label}</span>
                <span className="shrink-0 font-mono text-[12px] text-muted-foreground">{prev !== null && prev > 0 && s.value <= prev && <span className="mr-2">{pct(s.value, prev)} %</span>}<span className="text-foreground">{num(s.value)}</span></span>
              </div>
              <div className="h-3 bg-brand-50" title={`${s.label} : ${s.value}`}>
                <div className="h-full rounded-r-[3px]" style={{ width: `${(s.value / max) * 100}%`, minWidth: s.value ? 3 : 0, background: SERIES[0] }} />
              </div>
              {s.hint && <p className="mt-0.5 text-[11.5px] text-muted-foreground">{s.hint}</p>}
            </li>
          );
        })}
      </ol>
      <DataTable caption={caption} head={['Étape', 'Nombre', 'Taux']} rows={steps.map((s, i) => [s.label, String(s.value), i && steps[i - 1]!.value ? `${pct(s.value, steps[i - 1]!.value)} %` : '—'])} />
    </figure>
  );
}

/** Barre segmentée haute (un tout découpé en parts) + légende. Couleurs d'état passées par l'appelant. */
export function SegmentedBar({ parts, caption }: { parts: { label: string; value: number; color: string; ink?: 'white' | 'dark' }[]; caption: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const visible = parts.filter((p) => p.value > 0);
  return (
    <figure>
      {total === 0 ? <div className="h-7 bg-brand-50" /> : (
        <div className="flex h-7 gap-[2px]" role="img" aria-label={`${caption} : ${visible.map((p) => `${p.label} ${p.value}`).join(', ')}`}>
          {visible.map((p) => {
            const share = pct(p.value, total);
            return (
              <div key={p.label} className="flex items-center overflow-hidden rounded-[3px] px-1.5" style={{ flexGrow: p.value, flexBasis: 0, background: p.color }} title={`${p.label} : ${p.value} (${share} %)`}>
                {share >= 9 && <span className={cn('font-mono text-[11px] font-medium', p.ink === 'dark' ? 'text-foreground' : 'text-white')}>{share} %</span>}
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-3"><Legend items={parts.map((p) => ({ label: p.label, color: p.color, value: p.value }))} /></div>
      <DataTable caption={caption} head={['Statut', 'Comptes', 'Part']} rows={parts.map((p) => [p.label, String(p.value), `${pct(p.value, total)} %`])} />
    </figure>
  );
}

/** Tableau des valeurs (repli accessible de chaque graphique). */
function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <details className="mt-3 text-[12px]">
      <summary className="cursor-pointer font-mono text-[11px] text-muted-foreground hover:text-foreground">Voir les données</summary>
      <table className="mt-2 w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} className="border-b py-1 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cn('border-b border-border/60 py-1', j > 0 && 'font-mono tabular')}>{c}</td>)}</tr>)}</tbody>
      </table>
    </details>
  );
}
