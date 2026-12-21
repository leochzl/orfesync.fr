'use server';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq, ne, or } from 'drizzle-orm';
import { schema, getSettings, setSetting, normalizeTrialDays, trialLabel, TRIAL_CHOICES, setReferralCode } from '@orfesync/db-server';
import { emailHtml, sendEmail } from '@orfesync/auth/email';
import { db, requireAdmin } from './auth';
import { APP_URL } from '@/lib/urls';

const APP = APP_URL;
type Result = { ok?: boolean; error?: string; url?: string; userId?: string } | undefined;

async function audit(adminId: string, action: string, targetUserId: string | null, payload?: unknown) {
  await db().insert(schema.adminAudit).values({ id: crypto.randomUUID(), adminId, action, targetUserId, payload: payload ?? null });
}
const refresh = (...paths: string[]) => {
  for (const p of ['/', ...paths]) revalidatePath(p);
};
const isEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const clean = (v: FormDataEntryValue | null, max = 200) => String(v ?? '').trim().slice(0, max);

/** E-mail d'invitation : durée d'essai choisie, démarrage à la première connexion. */
async function sendInvitation(o: { email: string; firstName: string; url: string; trialDays: number; validityDays: number; accountReady?: boolean }) {
  const trial = trialLabel(o.trialDays);
  await sendEmail({
    to: o.email,
    subject: o.accountReady ? 'Votre compte OrfèSync est prêt 🎉' : 'Votre essai OrfèSync est prêt 🎉',
    text: `Bonjour ${o.firstName},\n\nVotre essai gratuit de ${trial} est prêt. Il démarre à votre première connexion.\nChoisissez votre mot de passe ici (lien valable ${o.validityDays} jours) :\n${o.url}\n\nÀ très vite,\nL’équipe OrfèSync`,
    html: emailHtml(`Bienvenue ${o.firstName} !`, [
      `Votre essai gratuit de ${trial} est prêt : toutes les fonctionnalités, sans carte bancaire. Il démarre à votre première connexion.`,
      'Votre stock, vos pièces et votre livre de police restent chez vous, sur votre appareil et dans la sauvegarde de votre choix.',
      `Ce lien est valable ${o.validityDays} jours.`,
    ], { label: 'Choisir mon mot de passe', url: o.url }),
  });
}

// ---------------------------------------------------------------- Demandes d'essai

export async function approveRequest(id: string, trialDaysInput?: number): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const [r] = await d.select().from(schema.trialRequest).where(eq(schema.trialRequest.id, id));
  if (!r) return { error: 'Demande introuvable' };
  const settings = await getSettings(d);
  const trialDays = normalizeTrialDays(trialDaysInput ?? r.trialDays, settings['trial.defaultDays']);
  const validityDays = settings['invite.validityDays'];
  const token = randomBytes(24).toString('base64url');
  await d.update(schema.trialRequest).set({ status: 'approved', inviteToken: token, inviteExpiresAt: new Date(Date.now() + validityDays * 864e5), trialDays, reviewedBy: admin.id, reviewedAt: new Date() }).where(eq(schema.trialRequest.id, id));
  const url = `${APP}/invitation?token=${token}`;
  try {
    await sendInvitation({ email: r.email, firstName: r.firstName, url, trialDays, validityDays, accountReady: !!r.userId });
  } catch (e) {
    await audit(admin.id, r.status === 'approved' ? 'trial.resend' : 'trial.approve', r.userId, { email: r.email, trialDays, emailError: String(e).slice(0, 200) });
    refresh('/demandes', '/ateliers');
    return { error: 'Invitation créée, mais l’e-mail n’est pas parti : copiez le lien.', url };
  }
  await audit(admin.id, r.status === 'approved' ? 'trial.resend' : 'trial.approve', r.userId, { email: r.email, trialDays });
  refresh('/demandes', '/ateliers');
  return { ok: true, url };
}

/** Lien d'invitation actuel (ou nouveau lien si expiré), sans renvoyer l'e-mail. */
export async function inviteLink(id: string): Promise<Result> {
  await requireAdmin();
  const d = db();
  const [r] = await d.select().from(schema.trialRequest).where(eq(schema.trialRequest.id, id));
  if (!r) return { error: 'Demande introuvable' };
  if (r.inviteToken && r.inviteExpiresAt && r.inviteExpiresAt > new Date()) return { ok: true, url: `${APP}/invitation?token=${r.inviteToken}` };
  if (r.status === 'converted') return { error: 'Le compte a déjà été créé.' };
  const settings = await getSettings(d);
  const token = randomBytes(24).toString('base64url');
  await d.update(schema.trialRequest).set({ status: 'approved', inviteToken: token, inviteExpiresAt: new Date(Date.now() + settings['invite.validityDays'] * 864e5), trialDays: r.trialDays ?? settings['trial.defaultDays'] }).where(eq(schema.trialRequest.id, id));
  refresh('/demandes');
  return { ok: true, url: `${APP}/invitation?token=${token}` };
}

export async function rejectRequest(id: string, notify: boolean): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const [r] = await d.select().from(schema.trialRequest).where(eq(schema.trialRequest.id, id));
  if (!r) return { error: 'Demande introuvable' };
  await d.update(schema.trialRequest).set({ status: 'rejected', reviewedBy: admin.id, reviewedAt: new Date(), inviteToken: null }).where(eq(schema.trialRequest.id, id));
  if (notify) {
    await sendEmail({
      to: r.email,
      subject: 'Votre demande d’essai OrfèSync',
      text: `Bonjour ${r.firstName},\n\nMerci pour votre intérêt pour OrfèSync. Nous ne pouvons pas donner suite à votre demande d’essai pour le moment.\nN’hésitez pas à nous écrire en répondant à cet e-mail si vous avez des questions.\n\nL’équipe OrfèSync`,
      html: emailHtml('Votre demande d’essai', [`Bonjour ${r.firstName},`, 'Merci pour votre intérêt pour OrfèSync. Nous ne pouvons pas donner suite à votre demande d’essai pour le moment.', 'Une question ? Répondez simplement à cet e-mail.']),
    }).catch(() => {});
  }
  await audit(admin.id, 'trial.reject', null, { email: r.email, notified: notify });
  refresh('/demandes');
  return { ok: true };
}

/** Suppression définitive d'une demande (tests, doublons, spam). Impossible une fois le compte créé. */
export async function deleteRequest(id: string): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const [r] = await d.select().from(schema.trialRequest).where(eq(schema.trialRequest.id, id));
  if (!r) return { error: 'Demande introuvable' };
  if (r.status === 'converted' || r.userId) return { error: 'Le compte a été créé : la demande ne peut plus être supprimée.' };
  await d.delete(schema.trialRequest).where(eq(schema.trialRequest.id, id));
  await audit(admin.id, 'trial.delete', null, { email: r.email });
  refresh('/demandes');
  return { ok: true };
}

export async function saveRequestNote(id: string, note: string): Promise<Result> {
  await requireAdmin();
  await db().update(schema.trialRequest).set({ adminNote: note.trim().slice(0, 2000) || null }).where(eq(schema.trialRequest.id, id));
  refresh('/demandes');
  return { ok: true };
}

// ---------------------------------------------------------------- Comptes

/**
 * « Ajouter un atelier » (docs/15_ADMIN.md §3) : compte sans mot de passe + essai en attente + invitation.
 * Signature compatible `useActionState`.
 */
export async function createAccount(_prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const email = clean(form.get('email')).toLowerCase();
  const firstName = clean(form.get('firstName'), 80);
  const lastName = clean(form.get('lastName'), 80);
  const city = clean(form.get('city'), 80) || null;
  const workshopType = form.get('workshopType') === 'fantasy' ? 'fantasy' : 'precious';
  const workshopName = clean(form.get('workshopName'), 120) || null;
  const note = clean(form.get('note'), 2000);
  const sendMail = form.get('sendEmail') === 'on';
  if (!firstName) return { error: 'Le prénom est obligatoire.' };
  if (!isEmail(email)) return { error: 'Adresse e-mail invalide.' };
  const [exists] = await d.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email));
  if (exists) return { error: 'Un compte existe déjà avec cette adresse.', userId: exists.id };
  const settings = await getSettings(d);
  const trialDays = normalizeTrialDays(form.get('trialDays'), settings['trial.defaultDays']);
  const validityDays = settings['invite.validityDays'];
  const userId = crypto.randomUUID();
  const now = new Date();
  const token = randomBytes(24).toString('base64url');
  await d.insert(schema.user).values({ id: userId, email, name: `${firstName} ${lastName}`.trim(), emailVerified: true, role: 'user', createdAt: now, updatedAt: now });
  await d.insert(schema.entitlement).values({ userId, status: 'trialing', trialDays, updatedAt: now });
  await d.insert(schema.trialRequest).values({
    id: crypto.randomUUID(), email, firstName, lastName, city, workshopType, workshopName, status: 'approved', source: 'admin', userId, trialDays,
    inviteToken: token, inviteExpiresAt: new Date(now.getTime() + validityDays * 864e5), reviewedBy: admin.id, reviewedAt: now,
  });
  if (note) await d.insert(schema.accountNote).values({ id: crypto.randomUUID(), userId, adminId: admin.id, adminEmail: admin.email, body: note });
  const url = `${APP}/invitation?token=${token}`;
  let mailError = false;
  if (sendMail) await sendInvitation({ email, firstName, url, trialDays, validityDays, accountReady: true }).catch(() => (mailError = true));
  await audit(admin.id, 'account.create', userId, { email, trialDays, emailSent: sendMail && !mailError });
  refresh('/ateliers', '/demandes');
  return mailError ? { error: 'Compte créé, mais l’e-mail n’est pas parti : copiez le lien ci-dessous.', url, userId } : { ok: true, url, userId };
}

/** Durée d'essai : `set` = essai de N jours à partir d'aujourd'hui (ou durée de l'essai en attente), `extend` = +N jours. */
export async function setTrial(userId: string, mode: 'set' | 'extend', daysInput: number): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const days = normalizeTrialDays(daysInput);
  const [e] = await d.select().from(schema.entitlement).where(eq(schema.entitlement.userId, userId));
  const [u] = await d.select({ createdAt: schema.user.createdAt }).from(schema.user).where(eq(schema.user.id, userId));
  if (!u) return { error: 'Compte introuvable' };
  const now = new Date();
  const keepStatus = e && e.status !== 'trialing' && e.status !== 'read_only' ? e.status : 'trialing';
  // Essai pas encore démarré : on change seulement sa durée (il démarrera à la 1re connexion).
  if (e && e.status === 'trialing' && !e.trialEndsAt && e.trialDays) {
    const trialDays = mode === 'extend' ? Math.min(365, e.trialDays + days) : days;
    await d.update(schema.entitlement).set({ trialDays, updatedAt: now }).where(eq(schema.entitlement.userId, userId));
    await d.update(schema.trialRequest).set({ trialDays }).where(and(eq(schema.trialRequest.userId, userId), eq(schema.trialRequest.status, 'approved')));
    await audit(admin.id, 'trial.set', userId, { trialDays, pending: true });
  } else {
    const currentEnd = e?.trialEndsAt ?? new Date(u.createdAt.getTime() + 30 * 864e5);
    const base = mode === 'extend' && currentEnd > now ? currentEnd : now;
    const trialEndsAt = new Date(base.getTime() + days * 864e5);
    await d.insert(schema.entitlement).values({ userId, status: 'trialing', trialEndsAt, trialStartedAt: e?.trialStartedAt ?? now, updatedAt: now })
      .onConflictDoUpdate({ target: schema.entitlement.userId, set: { status: keepStatus, trialEndsAt, updatedAt: now } });
    await audit(admin.id, mode === 'extend' ? 'trial.extend' : 'trial.set', userId, { days, trialEndsAt: trialEndsAt.toISOString() });
  }
  refresh('/ateliers', `/ateliers/${userId}`, '/abonnements');
  return { ok: true };
}

export async function setEntitlement(userId: string, status: 'active' | 'suspended' | 'trialing'): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  // « Réactiver » après suspension : abonnement Stripe → actif (le webhook / cron corrige ensuite), sinon retour à l'essai.
  if (status === 'trialing') {
    const [e] = await d.select({ sub: schema.entitlement.stripeSubscriptionId }).from(schema.entitlement).where(eq(schema.entitlement.userId, userId));
    if (e?.sub) status = 'active';
  }
  const now = new Date();
  const periodEnd = status === 'active' ? new Date(now.getTime() + 31 * 864e5) : null;
  await d.insert(schema.entitlement).values({ userId, status, currentPeriodEnd: periodEnd, updatedAt: now })
    .onConflictDoUpdate({ target: schema.entitlement.userId, set: { status, updatedAt: now, ...(status === 'active' ? { currentPeriodEnd: periodEnd } : {}) } });
  if (status === 'suspended') await d.delete(schema.session).where(eq(schema.session.userId, userId));
  await audit(admin.id, `entitlement.${status}`, userId);
  refresh('/ateliers', `/ateliers/${userId}`, '/abonnements');
  return { ok: true };
}

/** Offre posée à la main (atelier pilote, geste commercial) : `site` ouvre « Mon site » dans l'app. Stripe la remplace à la prochaine synchro d'un abonnement payant. */
export async function setOffer(userId: string, offer: 'app' | 'site'): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const now = new Date();
  await d.insert(schema.entitlement).values({ userId, status: 'trialing', offer, updatedAt: now })
    .onConflictDoUpdate({ target: schema.entitlement.userId, set: { offer, updatedAt: now } });
  await audit(admin.id, `offer.${offer}`, userId);
  refresh('/ateliers', `/ateliers/${userId}`, '/abonnements');
  return { ok: true };
}

export async function signOutUser(userId: string): Promise<Result> {
  const admin = await requireAdmin();
  await db().delete(schema.session).where(eq(schema.session.userId, userId));
  await audit(admin.id, 'user.signout', userId);
  refresh(`/ateliers/${userId}`);
  return { ok: true };
}

/** Lien de réinitialisation du mot de passe (jeton Better Auth, valable 24 h), envoyé à l'atelier et renvoyé à l'admin. */
export async function sendPasswordReset(userId: string): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const [u] = await d.select().from(schema.user).where(eq(schema.user.id, userId));
  if (!u) return { error: 'Compte introuvable' };
  const token = randomBytes(18).toString('base64url');
  const now = new Date();
  await d.insert(schema.verification).values({ id: crypto.randomUUID(), identifier: `reset-password:${token}`, value: userId, expiresAt: new Date(now.getTime() + 24 * 3600_000), createdAt: now, updatedAt: now });
  const url = `${APP}/reinitialiser?token=${token}`;
  const first = u.name.split(' ')[0] || 'Bonjour';
  let mailError = false;
  await sendEmail({
    to: u.email,
    subject: 'Choisir un nouveau mot de passe OrfèSync',
    text: `Bonjour ${first},\n\nVoici votre lien pour choisir un nouveau mot de passe (valable 24 heures) :\n${url}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.`,
    html: emailHtml('Nouveau mot de passe', [`Bonjour ${first},`, 'Voici votre lien pour choisir un nouveau mot de passe. Il est valable 24 heures.', 'Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.'], { label: 'Choisir un nouveau mot de passe', url }),
  }).catch(() => (mailError = true));
  await audit(admin.id, 'account.reset_password', userId, { emailSent: !mailError });
  return mailError ? { error: 'E-mail non envoyé : copiez le lien.', url } : { ok: true, url };
}

/** Renvoie l'invitation d'un compte pré-créé (mot de passe pas encore choisi). */
export async function resendAccountInvite(userId: string): Promise<Result> {
  await requireAdmin();
  const [r] = await db().select({ id: schema.trialRequest.id }).from(schema.trialRequest).where(eq(schema.trialRequest.userId, userId)).limit(1);
  if (!r) return { error: 'Aucune invitation liée à ce compte' };
  return approveRequest(r.id);
}

export async function updateAccount(userId: string, _prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const name = clean(form.get('name'), 160);
  const email = clean(form.get('email')).toLowerCase();
  if (!name) return { error: 'Le nom est obligatoire.' };
  if (!isEmail(email)) return { error: 'Adresse e-mail invalide.' };
  const [clash] = await d.select({ id: schema.user.id }).from(schema.user).where(and(eq(schema.user.email, email), ne(schema.user.id, userId)));
  if (clash) return { error: 'Cette adresse est déjà utilisée par un autre compte.' };
  const [before] = await d.select({ email: schema.user.email, name: schema.user.name }).from(schema.user).where(eq(schema.user.id, userId));
  await d.update(schema.user).set({ name, email, updatedAt: new Date() }).where(eq(schema.user.id, userId));
  if (before && before.email !== email) await d.update(schema.trialRequest).set({ email }).where(eq(schema.trialRequest.userId, userId));
  await audit(admin.id, 'account.update', userId, { from: before, to: { name, email } });
  refresh('/ateliers', `/ateliers/${userId}`);
  return { ok: true };
}

export async function addNote(userId: string, _prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const body = clean(form.get('body'), 4000);
  if (!body) return { error: 'Note vide.' };
  await db().insert(schema.accountNote).values({ id: crypto.randomUUID(), userId, adminId: admin.id, adminEmail: admin.email, body });
  refresh(`/ateliers/${userId}`);
  return { ok: true };
}

export async function deleteNote(noteId: string, userId: string): Promise<Result> {
  await requireAdmin();
  await db().delete(schema.accountNote).where(and(eq(schema.accountNote.id, noteId), eq(schema.accountNote.userId, userId)));
  refresh(`/ateliers/${userId}`);
  return { ok: true };
}

/** Suppression définitive — refusée tant qu'un abonnement Stripe est en cours (docs/15_ADMIN.md §5). */
export async function deleteUser(userId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (userId === admin.id) return { error: 'Impossible de supprimer votre propre compte' };
  const d = db();
  const [e] = await d.select().from(schema.entitlement).where(eq(schema.entitlement.userId, userId));
  if (e?.stripeSubscriptionId && (e.status === 'active' || e.status === 'past_due')) return { error: 'Abonnement Stripe en cours : résiliez-le d’abord dans Stripe.' };
  const [u] = await d.select({ email: schema.user.email }).from(schema.user).where(eq(schema.user.id, userId));
  // Effacement (RGPD art. 17) : les demandes d'essai (nom, e-mail, message) partent avec le compte.
  if (u) await d.delete(schema.trialRequest).where(or(eq(schema.trialRequest.userId, userId), eq(schema.trialRequest.email, u.email)));
  await d.delete(schema.user).where(eq(schema.user.id, userId));
  await audit(admin.id, 'user.delete', userId, { email: u?.email });
  refresh('/ateliers', '/abonnements');
  redirect('/ateliers');
}

// ---------------------------------------------------------------- Publications (docs/2_ARCHITECTURE.md §5.4)

/**
 * Modération d'une publication (vitrine, portail de dépôt, facture envoyée) : `revoked_at` posé = hors ligne.
 * Remise en ligne possible tant que l'atelier ne l'a pas retirée lui-même (l'app la republie de toute façon à la prochaine mise à jour).
 */
export async function setPublicationRevoked(id: string, revoked: boolean): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const [p] = await d.select({ userId: schema.publication.userId, kind: schema.publication.kind }).from(schema.publication).where(eq(schema.publication.id, id));
  if (!p) return { error: 'Publication introuvable' };
  const now = new Date();
  await d.update(schema.publication).set({ revokedAt: revoked ? now : null, updatedAt: now }).where(eq(schema.publication.id, id));
  await audit(admin.id, revoked ? 'publication.revoke' : 'publication.restore', p.userId, { id, kind: p.kind });
  refresh('/publications', `/ateliers/${p.userId}`);
  return { ok: true };
}

// ---------------------------------------------------------------- Annonces

const AUDIENCES = ['all', 'trialing', 'active', 'read_only'];
const TONES = ['info', 'success', 'warning'];
const parseDay = (v: FormDataEntryValue | null, endOfDay = false) => {
  const s = String(v ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T${endOfDay ? '23:59:59' : '00:00:00'}`);
  return Number.isNaN(d.getTime()) ? null : d;
};

export async function saveAnnouncement(id: string | null, _prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const message = clean(form.get('message'), 400);
  if (!message) return { error: 'Le message est obligatoire.' };
  const linkUrl = clean(form.get('linkUrl'), 500) || null;
  if (linkUrl && !/^https?:\/\//i.test(linkUrl) && !linkUrl.startsWith('/')) return { error: 'Le lien doit commencer par https:// ou /.' };
  const values = {
    title: clean(form.get('title'), 120) || null,
    message,
    tone: TONES.includes(String(form.get('tone'))) ? String(form.get('tone')) : 'info',
    audience: AUDIENCES.includes(String(form.get('audience'))) ? String(form.get('audience')) : 'all',
    linkUrl,
    linkLabel: clean(form.get('linkLabel'), 60) || null,
    startsAt: parseDay(form.get('startsAt')),
    endsAt: parseDay(form.get('endsAt'), true),
  };
  if (values.startsAt && values.endsAt && values.endsAt < values.startsAt) return { error: 'La date de fin précède la date de début.' };
  const d = db();
  if (id) await d.update(schema.announcement).set(values).where(eq(schema.announcement.id, id));
  else await d.insert(schema.announcement).values({ id: crypto.randomUUID(), ...values, active: true, createdBy: admin.email });
  await audit(admin.id, id ? 'announcement.update' : 'announcement.create', null, { title: values.title, audience: values.audience });
  refresh('/annonces');
  return { ok: true };
}

export async function toggleAnnouncement(id: string, active: boolean): Promise<Result> {
  const admin = await requireAdmin();
  await db().update(schema.announcement).set({ active }).where(eq(schema.announcement.id, id));
  await audit(admin.id, 'announcement.toggle', null, { id, active });
  refresh('/annonces');
  return { ok: true };
}

export async function deleteAnnouncement(id: string): Promise<Result> {
  const admin = await requireAdmin();
  await db().delete(schema.announcement).where(eq(schema.announcement.id, id));
  await audit(admin.id, 'announcement.delete', null, { id });
  refresh('/annonces');
  return { ok: true };
}

// ---------------------------------------------------------------- Réglages & équipe

export async function saveSettings(_prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const d = db();
  const trial = Number(form.get('trialDays'));
  const validity = Number(form.get('inviteDays'));
  if (!TRIAL_CHOICES.some((c) => c.days === trial)) return { error: 'Durée d’essai invalide.' };
  if (![3, 7, 14, 30].includes(validity)) return { error: 'Validité invalide.' };
  await setSetting(d, 'trial.defaultDays', trial);
  await setSetting(d, 'invite.validityDays', validity);
  await audit(admin.id, 'settings.update', null, { trialDays: trial, inviteDays: validity });
  refresh('/reglages', '/demandes');
  return { ok: true };
}

export async function promoteAdmin(_prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const email = clean(form.get('email')).toLowerCase();
  const d = db();
  const [u] = await d.select({ id: schema.user.id, role: schema.user.role }).from(schema.user).where(eq(schema.user.email, email));
  if (!u) return { error: 'Aucun compte avec cette adresse : créez-le d’abord.' };
  if (u.role === 'admin') return { error: 'Ce compte est déjà admin.' };
  await d.update(schema.user).set({ role: 'admin' }).where(eq(schema.user.id, u.id));
  await audit(admin.id, 'admin.promote', u.id, { email });
  refresh('/reglages');
  return { ok: true };
}

export async function demoteAdmin(userId: string): Promise<Result> {
  const admin = await requireAdmin();
  if (userId === admin.id) return { error: 'Vous ne pouvez pas retirer votre propre accès.' };
  const d = db();
  await d.update(schema.user).set({ role: 'user' }).where(eq(schema.user.id, userId));
  await d.delete(schema.session).where(eq(schema.session.userId, userId));
  await audit(admin.id, 'admin.demote', userId);
  refresh('/reglages');
  return { ok: true };
}

// ---------------------------------------------------------------- Support (docs/16_AIDE_SUPPORT.md §4)

/** Répondre à une demande : message visible dans l'app (Aide & contact › Mes demandes) + e-mail de notification. */
export async function replyTicket(ticketId: string, _prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const body = clean(form.get('body'), 5000);
  const resolve = form.get('resolve') === '1';
  if (body.length < 2) return { error: 'Message vide.' };
  const d = db();
  const [t] = await d.select().from(schema.supportTicket).where(eq(schema.supportTicket.id, ticketId));
  if (!t) return { error: 'Demande introuvable.' };
  const [u] = await d.select({ email: schema.user.email, name: schema.user.name }).from(schema.user).where(eq(schema.user.id, t.userId));
  await d.insert(schema.supportMessage).values({ id: crypto.randomUUID(), ticketId, author: 'admin', adminEmail: admin.email, body });
  await d.update(schema.supportTicket).set({ status: resolve ? 'resolved' : 'answered', userUnread: true, adminUnread: false, updatedAt: new Date() }).where(eq(schema.supportTicket.id, ticketId));
  if (u) {
    const first = (u.name ?? '').split(' ')[0] || 'Bonjour';
    const url = `${APP}/aide/demandes?id=${ticketId}`;
    await sendEmail({
      to: u.email,
      subject: `Réponse à votre demande n° ${t.number} — ${t.subject}`,
      text: `Bonjour ${first},\n\nNous avons répondu à votre demande « ${t.subject} ».\nLisez la réponse dans OrfèSync, menu Aide & contact › Mes demandes :\n${url}\n\nL’équipe OrfèSync`,
      html: emailHtml('Nous vous avons répondu', [`Bonjour ${first},`, `Nous avons répondu à votre demande n° ${t.number} : « ${t.subject} ».`, 'La réponse vous attend dans OrfèSync, menu Aide & contact › Mes demandes.'], { label: 'Lire la réponse', url }),
    }).catch(() => {});
  }
  await audit(admin.id, resolve ? 'support.reply_resolve' : 'support.reply', t.userId, { ticket: t.number });
  refresh('/support', `/support/${ticketId}`);
  return { ok: true };
}

export async function setTicketStatus(ticketId: string, status: 'new' | 'open' | 'answered' | 'resolved'): Promise<Result> {
  const admin = await requireAdmin();
  await db().update(schema.supportTicket).set({ status, updatedAt: new Date(), ...(status === 'resolved' ? { adminUnread: false } : {}) }).where(eq(schema.supportTicket.id, ticketId));
  await audit(admin.id, 'support.status', null, { ticketId, status });
  refresh('/support', `/support/${ticketId}`);
  return { ok: true };
}

/** Ouverture de la fiche : la demande n'est plus « non lue » côté équipe ; une nouvelle passe « En cours ». */
export async function markTicketSeen(ticketId: string) {
  await requireAdmin();
  const d = db();
  const [t] = await d.select({ status: schema.supportTicket.status, adminUnread: schema.supportTicket.adminUnread }).from(schema.supportTicket).where(eq(schema.supportTicket.id, ticketId));
  if (!t || (!t.adminUnread && t.status !== 'new')) return;
  await d.update(schema.supportTicket).set({ adminUnread: false, ...(t.status === 'new' ? { status: 'open' } : {}) }).where(eq(schema.supportTicket.id, ticketId));
}

// ---------------------------------------------------------------- Parrainage (docs/9_PROPAGATION.md §5)

/** Code de parrainage d'un compte : code personnalisé, statut « ambassadrice », libellé interne. */
export async function saveReferral(userId: string, _prev: Result, form: FormData): Promise<Result> {
  const admin = await requireAdmin();
  const code = clean(form.get('code'), 40).toLowerCase();
  const ambassador = form.get('ambassador') === 'on';
  const label = clean(form.get('label'), 120) || null;
  const r = await setReferralCode(db(), userId, { code, ambassador, label });
  if (!r.ok) return { error: r.error };
  await audit(admin.id, 'referral.set', userId, { code: r.code, ambassador, label });
  refresh('/parrainage', `/ateliers/${userId}`);
  return { ok: true };
}
