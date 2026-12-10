import type { Tone } from '@/components/ui/card';

/**
 * Tarifs TTC (docs/1_PRD.md : 9 €/mois ou 90 €/an) — seule source des montants dans l'admin (MRR estimé, renouvellements).
 * L'admin ne lit pas les prix Stripe : si les tarifs changent, modifier ici.
 */
export const PRICE = { monthly: 9, yearly: 90 } as const;
export const GRACE_DAYS = 7;
export const LEGACY_TRIAL_DAYS = 30;

export type AccountState = 'invited' | 'pending' | 'trialing' | 'expired' | 'active' | 'canceling' | 'past_due' | 'read_only' | 'suspended';

export const STATE: Record<AccountState, { label: string; tone: Tone; help: string }> = {
  invited: { label: 'Invité', tone: 'warning', help: 'Compte créé, mot de passe pas encore choisi' },
  pending: { label: 'Essai en attente', tone: 'primary', help: 'L’essai démarrera à la première connexion' },
  trialing: { label: 'En essai', tone: 'primary', help: 'Essai gratuit en cours' },
  expired: { label: 'Essai terminé', tone: 'neutral', help: 'Essai fini sans abonnement : lecture seule' },
  active: { label: 'Abonné', tone: 'success', help: 'Abonnement payant en cours' },
  canceling: { label: 'Résiliation programmée', tone: 'warning', help: 'Abonnement actif jusqu’à la fin de la période' },
  past_due: { label: 'Impayé', tone: 'danger', help: 'Dernier paiement en échec' },
  read_only: { label: 'Lecture seule', tone: 'neutral', help: 'Abonnement terminé' },
  suspended: { label: 'Suspendu', tone: 'danger', help: 'Suspendue par l’admin' },
};

export interface AccountLike {
  createdAt: Date;
  hasPassword: boolean;
  status: string | null;
  trialDays: number | null;
  trialEndsAt: Date | null;
  periodEnd: Date | null;
  cancelAtPeriodEnd: boolean | null;
}

/** Fin d'essai effective (même règle que l'app, apps/app/src/server/entitlement.ts). `null` = essai pas encore démarré. */
export function trialEnd(a: AccountLike): Date | null {
  if (a.trialEndsAt) return a.trialEndsAt;
  if (a.trialDays) return null;
  return new Date(a.createdAt.getTime() + LEGACY_TRIAL_DAYS * 864e5);
}

/** Statut lisible d'un compte, calculé comme l'app le voit. */
export function accountState(a: AccountLike, now = Date.now()): AccountState {
  const status = a.status ?? 'trialing';
  if (status === 'suspended') return 'suspended';
  if (!a.hasPassword) return 'invited';
  if (status === 'trialing') {
    const end = trialEnd(a);
    if (!end) return 'pending';
    return end.getTime() < now ? 'expired' : 'trialing';
  }
  if (status === 'active') {
    if (a.periodEnd && a.periodEnd.getTime() + GRACE_DAYS * 864e5 < now) return 'read_only';
    return a.cancelAtPeriodEnd ? 'canceling' : 'active';
  }
  if (status === 'past_due') return 'past_due';
  return 'read_only';
}

/** Type d'atelier (`trial_request.workshop_type`). */
export const WORKSHOP: Record<string, string> = { precious: 'Métaux précieux', fantasy: 'Fantaisie' };
export const WORKSHOP_OPTIONS = Object.entries(WORKSHOP).map(([value, label]) => ({ value, label }));
export const PLAN: Record<string, string> = { monthly: 'Mensuel', yearly: 'Annuel' };

export const REQUEST_STATE = {
  pending: { label: 'En attente', tone: 'warning' },
  approved: { label: 'Invitée', tone: 'primary' },
  expired: { label: 'Invitation expirée', tone: 'danger' },
  converted: { label: 'Compte créé', tone: 'success' },
  rejected: { label: 'Refusée', tone: 'neutral' },
} as const satisfies Record<string, { label: string; tone: Tone }>;
export type RequestState = keyof typeof REQUEST_STATE;
export function requestState(r: { status: string; inviteExpiresAt: Date | null }, now = Date.now()): RequestState {
  if (r.status === 'approved' && r.inviteExpiresAt && r.inviteExpiresAt.getTime() < now) return 'expired';
  return (r.status in REQUEST_STATE ? r.status : 'pending') as RequestState;
}

/** Libellés du journal d'administration. */
export function auditLabel(action: string): string {
  const map: Record<string, string> = {
    'trial.approve': 'Demande approuvée, invitation envoyée',
    'trial.reject': 'Demande refusée',
    'trial.delete': 'Demande supprimée',
    'trial.extend': 'Essai prolongé',
    'trial.set': 'Durée d’essai modifiée',
    'trial.resend': 'Invitation renvoyée',
    'account.create': 'Compte créé par l’admin',
    'account.update': 'Compte modifié',
    'account.reset_password': 'Lien de réinitialisation envoyé',
    'account.export': 'Export RGPD téléchargé',
    'account.export_csv': 'Export CSV de la liste',
    'account.note': 'Note interne ajoutée',
    'entitlement.active': 'Abonnement activé manuellement',
    'entitlement.suspended': 'Compte suspendu',
    'entitlement.trialing': 'Compte réactivé',
    'entitlement.read_only': 'Passé en lecture seule',
    'user.signout': 'Sessions révoquées',
    'user.delete': 'Compte supprimé',
    'publication.revoke': 'Publication mise hors ligne',
    'publication.restore': 'Publication remise en ligne',
    'announcement.create': 'Annonce créée',
    'announcement.update': 'Annonce modifiée',
    'announcement.toggle': 'Annonce activée / désactivée',
    'announcement.delete': 'Annonce supprimée',
    'settings.update': 'Réglages modifiés',
    'admin.promote': 'Accès admin donné',
    'admin.demote': 'Accès admin retiré',
    'referral.set': 'Code de parrainage modifié',
  };
  if (map[action]) return map[action];
  if (action.startsWith('params_review:')) return `Rappel barèmes envoyé (${action.slice(14)})`;
  return action;
}
export const AUDIT_GROUPS = [
  { key: 'comptes', label: 'Comptes', prefixes: ['account.', 'user.', 'entitlement.'] },
  { key: 'essais', label: 'Essais & demandes', prefixes: ['trial.'] },
  { key: 'contenu', label: 'Publications & annonces', prefixes: ['publication.', 'page.', 'announcement.'] },
  { key: 'systeme', label: 'Système & réglages', prefixes: ['settings.', 'admin.', 'params_review:'] },
] as const;

/** Durées d'essai proposées (miroir client de TRIAL_CHOICES, packages/db-server/src/trial.ts). */
export const TRIAL_OPTIONS = [
  { days: 14, label: '14 jours' },
  { days: 30, label: '30 jours' },
  { days: 90, label: '3 mois' },
  { days: 180, label: '6 mois' },
] as const;
export const trialText = (days: number | null | undefined) => TRIAL_OPTIONS.find((o) => o.days === days)?.label ?? (days ? `${days} jours` : '30 jours');

/** Public d'une annonce (Admin › Annonces). */
export const AUDIENCE_OPTIONS = [
  { value: 'all', label: 'Tout le monde' },
  { value: 'trialing', label: 'En essai' },
  { value: 'active', label: 'Abonnés' },
  { value: 'read_only', label: 'Lecture seule / suspendus' },
];
export const AUDIENCE_LABEL = Object.fromEntries(AUDIENCE_OPTIONS.map((o) => [o.value, o.label])) as Record<string, string>;
