/** Alerte « cet appareil ne se synchronise plus » : seulement en ligne, après 24 h sans synchro réussie. */
export const SYNC_ALERT_AFTER_MS = 24 * 3600_000;

export function syncAlert(lastOkAt: string | null | undefined, now: Date, online: boolean, target?: string): string | null {
  if (!online || !lastOkAt) return null;
  const since = now.getTime() - new Date(lastOkAt).getTime();
  if (!(since > SYNC_ALERT_AFTER_MS)) return null;
  const h = Math.floor(since / 3600_000);
  const d = h < 48 ? `${h} heures` : `${Math.floor(h / 24)} jours`;
  return `Cet appareil ne s’est pas synchronisé depuis ${d}. Vérifiez votre connexion${target ? ` à ${target}` : ''}.`;
}
