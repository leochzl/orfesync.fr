'use client';
/**
 * Supprimer modèles, déclinaisons et pièces depuis l'interface (règles : `@/lib/domain/deletion`).
 * - Rien en stock (aucun contre-mouvement) : pas de question pour une seule fiche, toast « Annuler » 8 s.
 * - Pièces en stock, ou plusieurs fiches : confirmation (le journal reçoit un contre-mouvement, pas d'annulation).
 * - Rien de supprimable : on explique pourquoi et on propose d'archiver.
 */
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { confirmDialog } from '@/components/ui/confirm';
import { applyDelete, blockedSummary, planDelete, restoreDeleted, type DeletePlan } from '@/lib/domain/deletion';

const n = (count: number, one: string, many: string) => `${count.toLocaleString('fr-FR')} ${count > 1 ? many : one}`;

function keptText(plan: DeletePlan): string {
  const parts: string[] = [];
  if (plan.keptModels.length) parts.push(`${n(plan.keptModels.length, 'modèle gardé', 'modèles gardés')} (${blockedSummary(plan.keptModels.flatMap((m) => m.reasons))})`);
  if (plan.keptVariants.length) parts.push(`${n(plan.keptVariants.length, 'déclinaison gardée', 'déclinaisons gardées')} (${blockedSummary(plan.keptVariants.flatMap((v) => v.reasons))})`);
  if (plan.keptPieces.length) parts.push(`${n(plan.keptPieces.length, 'pièce gardée', 'pièces gardées')} (${blockedSummary(plan.keptPieces)})`);
  return parts.join(' · ');
}

/** Archive ce qui ne peut pas être supprimé (modèles, déclinaisons). Les pièces n'ont pas d'archive : elles restent. */
async function archiveKept(plan: DeletePlan) {
  const store = db();
  await store.batch((b) => {
    for (const m of plan.keptModels) b.update('models', m.id, { archived: true });
    for (const v of plan.keptVariants) b.update('variants', v.id, { archived: true });
  });
}

/**
 * Demande, explique, supprime. Renvoie true si quelque chose a été supprimé.
 * `what` : nom de la fiche pour une suppression unitaire (« Bague Lune », « TRL-26A-0001 »).
 */
export async function deleteCatalog(target: { modelIds?: string[]; variantIds?: string[]; pieceIds?: string[] }, what?: string): Promise<boolean> {
  const store = db();
  const plan = planDelete(store, target);
  const archivable = plan.keptModels.length + plan.keptVariants.length;
  const count = plan.models.length + (plan.models.length ? 0 : plan.variants.length) + (plan.models.length || plan.variants.length ? 0 : plan.pieces.length);

  if (!count) {
    const kept = keptText(plan);
    if (!archivable) {
      toast.error(`Impossible de supprimer${what ? ` « ${what} »` : ''} : ${blockedSummary(plan.keptPieces)}.`, { duration: 10_000 });
      return false;
    }
    const ok = await confirmDialog({
      title: what ? `« ${what} » ne peut pas être supprimé` : 'Rien ne peut être supprimé',
      description: `${kept}. Le journal et le livre de police ne s’effacent jamais. Archivez plutôt : la fiche disparaît des listes, son historique reste.`,
      confirmLabel: 'Archiver',
      cancelLabel: 'Fermer',
    });
    if (ok) {
      await archiveKept(plan);
      toast.success(archivable > 1 ? `${archivable} fiches archivées` : 'Fiche archivée');
    }
    return false;
  }

  const headline = plan.models.length ? n(plan.models.length, 'modèle', 'modèles') : plan.variants.length ? n(plan.variants.length, 'déclinaison', 'déclinaisons') : n(plan.pieces.length, 'pièce', 'pièces');
  const lines: string[] = [];
  if (plan.models.length) lines.push(plan.variants.length ? `Avec ${plan.variants.length > 1 ? `les ${plan.variants.length} déclinaisons` : 'sa déclinaison'}` : 'Aucune déclinaison');
  if (plan.pieces.length) lines.push(`${n(plan.pieces.length, 'pièce en stock sort', 'pièces en stock sortent')} du stock : un contre-mouvement d’inventaire est écrit au journal (rien n’est effacé)`);
  const online = plan.models.filter((id) => store.get('models', id)?.online).length;
  if (online) lines.push(`${n(online, 'modèle reste', 'modèles restent')} sur votre boutique en ligne : retirez-les aussi là-bas`);
  const kept = keptText(plan);

  const single = count === 1 && !plan.reverse.length && !kept;
  if (!single) {
    const ok = await confirmDialog({
      title: what && count === 1 ? `Supprimer « ${what} » ?` : `Supprimer ${headline} ?`,
      description: [...lines, kept && `${kept} : à archiver plutôt`].filter(Boolean).join('. ') + (plan.reverse.length ? '. Cette suppression ne peut pas être annulée.' : '.'),
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return false;
  }
  const { removed } = await applyDelete(store, plan);
  const msg = what && count === 1 ? `Supprimé : « ${what} »` : `Supprimé : ${headline}`;
  if (plan.reverse.length) toast.success(msg);
  else toast(msg, { duration: 8000, action: { label: 'Annuler', onClick: () => void restoreDeleted(db(), removed) } });
  return true;
}
