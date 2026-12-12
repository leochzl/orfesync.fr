import type { DraftProgress } from '@/lib/domain/atelier-views';
import { cn } from '@/lib/utils';

/** Avance d'un brouillon (fonte, fabrication) sur la ligne de liste : ▮▮▯▯ 2/4 · prochaine étape. */
export function DraftSteps({ progress, className }: { progress: DraftProgress; className?: string }) {
  const { done, total, next } = progress;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2 text-[12.5px] text-muted-foreground', className)} title={`${done} étape${done > 1 ? 's' : ''} sur ${total}`}>
      <span aria-hidden className="flex shrink-0 gap-0.5">
        {Array.from({ length: total }, (_, i) => <span key={i} className={cn('h-1.5 w-3', i < done ? 'bg-primary' : 'bg-border')} />)}
      </span>
      <span className="tabular-nums">{done}/{total}</span>
      <span className="truncate">{next ? `· reste : ${next}` : '· prêt à valider'}</span>
    </span>
  );
}
