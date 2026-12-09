'use client';
import { toast } from 'sonner';

/** Erreur d'écriture en lecture seule (essai ou abonnement terminé) — reconnue par son nom, quel que soit le module. */
export const isReadOnlyError = (e: unknown) => !!e && typeof e === 'object' && (e as { name?: string }).name === 'ReadOnlyError';

let last = 0;
/** Un seul message clair (pas de rafale), avec un accès direct à l'abonnement. */
export function notifyReadOnly() {
  if (Date.now() - last < 4000) return;
  last = Date.now();
  toast('Lecture seule : rien n’a été modifié', {
    id: 'read-only',
    description: 'Vous pouvez tout consulter et tout exporter. Abonnez-vous pour reprendre la saisie, exactement où vous en étiez.',
    action: { label: 'M’abonner', onClick: () => { location.href = '/reglages?onglet=abonnement'; } },
    duration: 8000,
  });
}
