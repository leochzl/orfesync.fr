/** Libellés partagés : synchro des appareils (`device_heartbeat`) et e-mails envoyés (`notification_log`, `email_log`). */

/** Modes de synchro remontés par l'app. */
export const SYNC_MODE: Record<string, string> = { cloud: 'Cloud OrfèSync', drive: 'Google Drive', onedrive: 'OneDrive', nextcloud: 'Nextcloud', local: 'Sur cet appareil' };
/** États de synchro remontés par l'app. */
export const SYNC_STATE: Record<string, string> = { idle: 'OK', syncing: 'En cours', offline: 'Hors ligne', error: 'En erreur', 'needs-remote': 'À reconnecter', foreign: 'Données d’un autre compte' };
/** Mode sans sauvegarde automatique (rien ne quitte l'appareil). */
export const LOCAL_MODE = 'local';

/** E-mails de compte (`notification_log`) : sécurité et abonnement. */
const ACCOUNT_EMAIL: Record<string, string> = {
  signin_new: 'Nouvelle connexion',
  password_changed: 'Mot de passe modifié',
  payment_failed: 'Paiement échoué',
  billing_invoice: 'Reçu d’abonnement',
  billing_cancel_scheduled: 'Résiliation programmée',
  billing_ended: 'Abonnement terminé',
  billing_trial_reminder: 'Rappel de fin d’essai',
  billing_trial_ended: 'Essai terminé',
};
/** E-mails envoyés par l'atelier (`email_log`) : type seulement. */
const WORKSHOP_EMAIL: Record<string, string> = {
  invoice: 'Facture', receipt: 'Ticket', ticket: 'Ticket', reminder: 'Relance', order: 'Suivi de commande', order_tracking: 'Suivi de commande',
  consignment: 'Bon de dépôt', consignment_reminder: 'Rappel d’échéance de dépôt', consignment_statement: 'Relevé de dépôt', certificate: 'Certificat',
};

export const accountEmailLabel = (kind: string) => ACCOUNT_EMAIL[kind] ?? kind;
export const workshopEmailLabel = (kind: string) => WORKSHOP_EMAIL[kind] ?? kind;
