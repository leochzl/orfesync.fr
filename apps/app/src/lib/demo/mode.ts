/**
 * Mode démonstration : un atelier d'exemple fictif, dans une base locale séparée (`orfesync_demo_{compte}`).
 * Rien ne quitte l'appareil : pas de synchro, pas d'e-mail, pas de publication. Les vraies données ne sont pas touchées.
 */
const KEY = 'ofs-demo';

/**
 * Version de l'atelier d'exemple. À augmenter quand le remplissage change (photos, modèles…) : une démonstration
 * plus ancienne est alors effacée et refaite à l'ouverture (base de démonstration seulement, jamais les vraies données).
 */
export const DEMO_VERSION = 2;

export const DEMO_BLOCKED = 'Indisponible en mode démonstration : rien ne quitte cet appareil.';

export function isDemo(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setDemo(on: boolean) {
  if (on) localStorage.setItem(KEY, '1');
  else localStorage.removeItem(KEY);
}

/** Nom de la base locale à ouvrir pour un compte. */
export const storeKey = (accountKey: string) => (isDemo() ? `demo_${accountKey}` : accountKey);
