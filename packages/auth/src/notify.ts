/**
 * E-mails de sécurité et d'abonnement (connexion depuis un nouvel appareil, mot de passe modifié, paiement refusé).
 * Aucune donnée de l'atelier : appareil, date, IP du compte uniquement. `notify` ne lève jamais d'exception.
 */
import { and, desc, eq, gte } from 'drizzle-orm';
import { schema, type Db } from '@orfesync/db-server';
import { emailHtml, sendEmail } from './email';
import { deviceLabel, type ServerEventKind } from './notifications';

export type NotifyData = Record<string, string | number>;
export interface NotifyOptions {
  /** Anti-doublon : si une ligne du journal porte déjà cette clé (depuis `dedupeSince`), rien n'est envoyé. */
  dedupeKey?: string;
  dedupeSince?: Date;
  now?: Date;
}
export interface NotifyResult { email: 'sent' | 'failed' | 'skipped'; deduped?: boolean }

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.orfesync.fr').replace(/\/$/, '');
const firstName = (name?: string | null) => (name ?? '').trim().split(/\s+/)[0] ?? '';
const parisDateTime = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  return (Number.isNaN(d.getTime()) ? new Date() : d).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/Paris' });
};

interface EmailContent { subject: string; title: string; paragraphs: string[]; cta: { label: string; url: string } }

export function instantEmail(kind: ServerEventKind, data: NotifyData = {}, name?: string | null): EmailContent {
  const d = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]));
  const hello = firstName(name) ? `Bonjour ${firstName(name)},` : 'Bonjour,';
  const url = (p: string) => `${appUrl()}${p}`;
  switch (kind) {
    case 'signin_new':
      return {
        subject: 'Nouvelle connexion à votre compte OrfèSync',
        title: 'Nouvelle connexion',
        paragraphs: [hello, 'Votre compte OrfèSync vient d’être utilisé depuis un nouvel appareil :', `Appareil : ${d.label ?? 'inconnu'}`, `Date : ${parisDateTime(d.at)} (heure de Paris)`, `Adresse IP : ${d.ip || 'inconnue'}`, 'Si c’est bien vous, vous n’avez rien à faire. Sinon, changez votre mot de passe dès maintenant.'],
        cta: { label: 'Changer mon mot de passe', url: url('/reglages?onglet=securite') },
      };
    case 'password_changed':
      return {
        subject: 'Votre mot de passe OrfèSync a été modifié',
        title: 'Mot de passe modifié',
        paragraphs: [hello, `Le mot de passe de votre compte a été modifié le ${parisDateTime(d.at)} (heure de Paris).`, 'Si c’est bien vous, vous n’avez rien à faire. Sinon, réinitialisez votre mot de passe sans attendre et répondez à cet e-mail pour nous prévenir.'],
        cta: { label: 'Sécurité du compte', url: url('/reglages?onglet=securite') },
      };
    case 'payment_failed':
      return {
        subject: 'Le paiement de votre abonnement OrfèSync a échoué',
        title: 'Paiement refusé',
        paragraphs: [hello, 'Nous n’avons pas pu encaisser le paiement de votre abonnement OrfèSync.', 'Mettez à jour votre moyen de paiement pour continuer sans interruption. Quoi qu’il arrive, vos données restent sur vos appareils et restent exportables.'],
        cta: { label: 'Mettre à jour mon paiement', url: url('/reglages?onglet=abonnement') },
      };
  }
}

export async function notify(db: Db, userId: string, kind: ServerEventKind, data: NotifyData = {}, opts: NotifyOptions = {}): Promise<NotifyResult> {
  try {
    const now = opts.now ?? new Date();
    if (opts.dedupeKey) {
      const conds = [eq(schema.notificationLog.userId, userId), eq(schema.notificationLog.dedupeKey, opts.dedupeKey)];
      if (opts.dedupeSince) conds.push(gte(schema.notificationLog.createdAt, opts.dedupeSince));
      const [dup] = await db.select({ id: schema.notificationLog.id }).from(schema.notificationLog).where(and(...conds)).limit(1);
      if (dup) return { email: 'skipped', deduped: true };
    }
    const [u] = await db.select({ email: schema.user.email, name: schema.user.name }).from(schema.user).where(eq(schema.user.id, userId));
    if (!u) return { email: 'skipped' };
    const c = instantEmail(kind, data, u.name);
    let status: 'sent' | 'failed' = 'sent';
    try {
      await sendEmail({
        to: u.email,
        subject: c.subject,
        text: [...c.paragraphs, `${c.cta.label} : ${c.cta.url}`].join('\n\n'),
        html: emailHtml(c.title, c.paragraphs, c.cta, { footnote: 'E-mail de sécurité ou d’abonnement : il est toujours envoyé.' }),
      });
    } catch (e) {
      console.error('[notify:email]', kind, e);
      status = 'failed';
    }
    await db.insert(schema.notificationLog).values({ id: crypto.randomUUID(), userId, kind, channel: 'email', status, dedupeKey: opts.dedupeKey ?? null, data, createdAt: now, sentAt: status === 'sent' ? now : null });
    return { email: status };
  } catch (e) {
    console.error('[notify]', kind, e);
    return { email: 'failed' };
  }
}

/**
 * Connexion depuis un appareil inconnu → `signin_new`. Rien à la toute première connexion du compte.
 * Appareil connu = une autre session du même libellé, ou une alerte déjà envoyée pour ce libellé il y a moins de 180 jours.
 */
export async function notifySignIn(db: Db, s: { id: string; userId: string; userAgent?: string | null; ipAddress?: string | null; createdAt?: Date; impersonatedBy?: unknown }) {
  try {
    if (s.impersonatedBy) return;
    const label = deviceLabel(s.userAgent);
    const others = (await db.select({ id: schema.session.id, ua: schema.session.userAgent }).from(schema.session)
      .where(eq(schema.session.userId, s.userId)).orderBy(desc(schema.session.createdAt)).limit(50)).filter((x) => x.id !== s.id);
    const [anyLog] = others.length ? [] : await db.select({ id: schema.notificationLog.id }).from(schema.notificationLog).where(eq(schema.notificationLog.userId, s.userId)).limit(1);
    if (!others.length && !anyLog) return;
    if (others.some((x) => deviceLabel(x.ua) === label)) return;
    const now = s.createdAt ?? new Date();
    await notify(db, s.userId, 'signin_new', { label, ip: (s.ipAddress ?? '').slice(0, 64), at: now.toISOString() }, { dedupeKey: `signin:${label}`, dedupeSince: new Date(now.getTime() - 180 * 864e5), now });
  } catch (e) {
    console.error('[notify:signin]', e);
  }
}

/** Mot de passe modifié → `password_changed` (une seule alerte par minute). */
export async function notifyPasswordChanged(db: Db, userId: string) {
  const now = new Date();
  await notify(db, userId, 'password_changed', { at: now.toISOString() }, { dedupeKey: `pwd:${now.toISOString().slice(0, 16)}`, now });
}
