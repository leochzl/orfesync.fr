/** Support in-app (docs/16_AIDE_SUPPORT.md §4) — constantes sans dépendance, importables côté navigateur. */

export const SUPPORT_KINDS = {
  bug: { label: 'Un problème', short: 'Problème', hint: 'Quelque chose ne marche pas comme prévu.' },
  question: { label: 'Une question', short: 'Question', hint: 'Vous ne trouvez pas comment faire.' },
  idea: { label: 'Une idée', short: 'Idée', hint: 'Une amélioration qui vous ferait gagner du temps.' },
} as const;
export type SupportKind = keyof typeof SUPPORT_KINDS;
export const isSupportKind = (k: unknown): k is SupportKind => typeof k === 'string' && k in SUPPORT_KINDS;

export const SUPPORT_STATUS = {
  new: { label: 'Envoyée', admin: 'Nouvelle' },
  open: { label: 'En cours', admin: 'En cours' },
  answered: { label: 'Réponse reçue', admin: 'Répondue' },
  resolved: { label: 'Résolue', admin: 'Résolue' },
} as const;
export type SupportStatus = keyof typeof SUPPORT_STATUS;
export const isSupportStatus = (s: unknown): s is SupportStatus => typeof s === 'string' && s in SUPPORT_STATUS;

export const SUPPORT_LIMITS = { subject: 140, body: 5000, perDay: 10 } as const;
