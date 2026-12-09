import 'server-only';
import type Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { schema, type Db } from '@orfesync/db-server';
import { accountEmail, sendEmail, type AccountEmail } from '@orfesync/auth/email';

/**
 * E-mails d'abonnement envoyés par OrfèSync (docs/19_ABONNEMENT.md §5) — remplacent les reçus génériques de Stripe.
 * Chacun part UNE seule fois : la ligne du journal (id déterministe) est réservée avant l'envoi, de façon atomique,
 * ce qui protège des webhooks Stripe reçus en double ou en parallèle.
 */
export type BillingMessage =
  | { type: 'invoice'; invoice: Stripe.Invoice; plan: 'monthly' | 'yearly'; periodEnd: Date | null; planAmount?: number | null }
  | { type: 'cancel_scheduled'; subId: string; endsAt: Date }
  | { type: 'ended'; subId: string }
  | { type: 'trial_reminder'; days: 7 | 1; trialEndsAt: Date }
  | { type: 'trial_ended'; trialEndsAt: Date };

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.orfesync.fr').replace(/\/$/, '');
const euros = (cents: number, currency = 'eur') => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100).replace(/ /g, ' ');
const day = (d: Date | number) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const PLAN = { monthly: 'Mensuelle', yearly: 'Annuelle' } as const;
const PLAN_PRICE = { monthly: 900, yearly: 9000 } as const;
const firstName = (name?: string | null) => (name ?? '').trim().split(/\s+/)[0] ?? '';

/** Clé d'anti-doublon de chaque message. */
function keyOf(m: BillingMessage): string | null {
  switch (m.type) {
    case 'invoice': return m.invoice.id ? `invoice:${m.invoice.id}` : null;
    case 'cancel_scheduled': return `cancel:${m.subId}:${m.endsAt.toISOString().slice(0, 10)}`;
    case 'ended': return `ended:${m.subId}`;
    case 'trial_reminder': return `trial:${m.days}:${m.trialEndsAt.toISOString().slice(0, 10)}`;
    case 'trial_ended': return `trial:0:${m.trialEndsAt.toISOString().slice(0, 10)}`;
  }
}

/** Contenu de l'e-mail (null = rien à envoyer, ex. facture à 0 € hors souscription). Exporté pour les aperçus et les tests. */
export function billingEmailContent(m: BillingMessage, name?: string | null): AccountEmail | null {
  const app = appUrl();
  const hello = firstName(name) ? `Bonjour ${firstName(name)},` : 'Bonjour,';
  const manage = { label: 'Gérer mon abonnement', url: `${app}/reglages?onglet=abonnement` };
  switch (m.type) {
    case 'invoice': {
      const inv = m.invoice;
      const line = inv.lines?.data?.[0];
      const start = line?.period?.start ? line.period.start * 1000 : null;
      const end = line?.period?.end ? line.period.end * 1000 : m.periodEnd?.getTime() ?? null;
      const created = inv.billing_reason === 'subscription_create';
      if (!inv.amount_paid) {
        if (!created) return null;
        // Souscription pendant l'essai : rien n'est prélevé avant la fin de l'essai.
        const first = end ?? m.periodEnd?.getTime();
        const amount = euros(m.planAmount ?? PLAN_PRICE[m.plan]);
        return {
          subject: 'Votre abonnement OrfèSync est confirmé',
          eyebrow: 'Abonnement confirmé',
          title: 'Merci, c’est tout bon !',
          preheader: first ? `Rien n’est prélevé avant la fin de votre essai, le ${day(first)}.` : 'Votre abonnement est confirmé.',
          paragraphs: [hello, 'Votre abonnement OrfèSync est confirmé. Vous gardez votre essai gratuit jusqu’au bout : rien n’est prélevé aujourd’hui.'],
          rows: [
            { k: 'Formule', v: `${PLAN[m.plan]} · ${amount}${m.plan === 'yearly' ? ' / an' : ' / mois'}` },
            ...(first ? [{ k: '1er prélèvement', v: day(first) }] : []),
            { k: 'Aujourd’hui', v: euros(0), total: true },
          ],
          after: ['Vous recevrez un reçu à chaque paiement. Vous pouvez changer de formule ou résilier à tout moment, sans frais, avant cette date.'],
          cta: manage,
        };
      }
      const tax = inv.total_excluding_tax != null ? inv.total - inv.total_excluding_tax : 0;
      const rows: NonNullable<AccountEmail['rows']> = [
        { k: 'Formule', v: PLAN[m.plan] },
        ...(start && end ? [{ k: 'Période', v: `du ${day(start)} au ${day(end)}` }] : []),
        { k: 'Payé le', v: day((inv.status_transitions?.paid_at ?? inv.created) * 1000) },
        ...(inv.number ? [{ k: 'Facture', v: inv.number }] : []),
        ...(tax > 0 ? [{ k: 'Dont TVA', v: euros(tax, inv.currency) }] : []),
        { k: 'Total payé', v: euros(inv.amount_paid, inv.currency), total: true },
      ];
      return {
        subject: created ? 'Bienvenue ! Votre abonnement OrfèSync est actif' : `Reçu de votre paiement OrfèSync (${euros(inv.amount_paid, inv.currency)})`,
        eyebrow: created ? 'Abonnement actif' : 'Reçu de paiement',
        title: created ? 'Bienvenue, votre abonnement est actif.' : 'Paiement bien reçu, merci !',
        preheader: `${euros(inv.amount_paid, inv.currency)} payés${end ? ` · prochaine échéance le ${day(end)}` : ''}.`,
        paragraphs: [hello, created ? 'Merci pour votre confiance ! Votre paiement est bien reçu et OrfèSync est entièrement ouvert : continuez exactement là où vous en étiez.' : 'Nous avons bien reçu le paiement de votre abonnement OrfèSync. Voici votre reçu.'],
        rows,
        after: [
          end ? `Prochaine échéance : le ${day(end)}. Renouvellement automatique, résiliable à tout moment.` : '',
          'Votre facture est disponible en PDF (utile pour votre comptabilité : c’est une dépense professionnelle). Retrouvez toutes vos factures dans Paramètres › Abonnement.',
        ],
        cta: inv.invoice_pdf ? { label: 'Télécharger la facture (PDF)', url: inv.invoice_pdf } : manage,
        link: inv.hosted_invoice_url ? { label: 'Voir la facture en ligne', url: inv.hosted_invoice_url } : undefined,
      };
    }
    case 'cancel_scheduled':
      return {
        subject: 'Résiliation de votre abonnement OrfèSync enregistrée',
        eyebrow: 'Résiliation enregistrée',
        title: 'C’est noté, plus aucun prélèvement.',
        preheader: `OrfèSync reste entièrement ouvert jusqu’au ${day(m.endsAt)}.`,
        paragraphs: [hello, `Votre résiliation est enregistrée : plus aucun prélèvement ne sera fait. OrfèSync reste entièrement ouvert jusqu’au ${day(m.endsAt)}.`, 'Ensuite, l’application passe en lecture seule : vos données restent sur votre appareil, consultables et exportables à tout moment.'],
        rows: [{ k: 'Accès complet', v: `jusqu’au ${day(m.endsAt)}` }, { k: 'Prélèvements', v: 'aucun' }],
        after: ['Vous changez d’avis ? Réactivez votre abonnement en un clic avant cette date, dans Paramètres › Abonnement.', 'Un mot sur ce qui vous a manqué nous aiderait beaucoup : répondez simplement à cet e-mail.'],
        cta: { label: 'Réactiver mon abonnement', url: manage.url },
      };
    case 'ended':
      return {
        subject: 'Votre abonnement OrfèSync est terminé',
        eyebrow: 'Abonnement terminé',
        title: 'Vos données restent chez vous.',
        preheader: 'OrfèSync est maintenant en lecture seule : tout reste consultable et exportable.',
        paragraphs: [hello, 'Votre abonnement OrfèSync est terminé. L’application passe en lecture seule : vous pouvez tout consulter et tout exporter, mais plus rien modifier.', 'Vos données ne sont jamais supprimées par la fin de l’abonnement : elles restent sur votre appareil. Vous pouvez vous réabonner à tout moment et reprendre exactement où vous en étiez.'],
        cta: { label: 'Me réabonner', url: manage.url },
      };
    case 'trial_reminder':
      return {
        subject: m.days === 7 ? 'Votre essai OrfèSync se termine dans 7 jours' : 'Dernier jour d’essai OrfèSync',
        eyebrow: m.days === 7 ? 'Essai gratuit · J-7' : 'Essai gratuit · dernier jour',
        title: m.days === 7 ? 'Plus que 7 jours d’essai.' : 'Votre essai se termine demain.',
        preheader: `Votre essai gratuit se termine le ${day(m.trialEndsAt)}.`,
        paragraphs: [hello, `Votre essai gratuit se termine le ${day(m.trialEndsAt)}. Pour continuer sans interruption, choisissez votre formule en une minute.`, m.days === 7 ? 'Bon à savoir : en vous abonnant maintenant, vous gardez vos jours d’essai restants. Le premier prélèvement n’a lieu qu’à la fin de l’essai.' : 'Quoi qu’il arrive, vos données restent sur votre appareil : sans abonnement, l’application passe simplement en lecture seule et tout reste exportable.'],
        rows: [{ k: 'Mensuel', v: '9 € / mois' }, { k: 'Annuel', v: '90 € / an · 2 mois offerts' }],
        after: ['Sans engagement, TVA incluse, résiliable à tout moment.'],
        cta: { label: 'Choisir ma formule', url: manage.url },
      };
    case 'trial_ended':
      return {
        subject: 'Votre essai OrfèSync est terminé',
        eyebrow: 'Essai terminé',
        title: 'Votre essai est terminé.',
        preheader: 'OrfèSync passe en lecture seule : vos données restent chez vous, consultables et exportables.',
        paragraphs: [hello, 'Votre essai gratuit d’OrfèSync est terminé. L’application passe en lecture seule : tout reste consultable et exportable, mais plus rien n’est modifiable.', 'Abonnez-vous pour reprendre exactement où vous en étiez : rien n’est perdu, vos données sont restées sur votre appareil.'],
        rows: [{ k: 'Mensuel', v: '9 € / mois' }, { k: 'Annuel', v: '90 € / an · 2 mois offerts' }],
        after: ['Sans engagement, TVA incluse, résiliable à tout moment. Une question ? Répondez à cet e-mail.'],
        cta: { label: 'Reprendre avec OrfèSync', url: manage.url },
      };
  }
}

/** Envoie un e-mail d'abonnement une seule fois. Renvoie `sent`, `duplicate` ou `skipped`. */
export async function sendBillingEmail(db: Db, userId: string, m: BillingMessage): Promise<'sent' | 'duplicate' | 'skipped'> {
  const key = keyOf(m);
  if (!key) return 'skipped';
  // Reçu : uniquement pour un paiement récent (pas de rattrapage d'anciennes factures lors d'une resynchronisation).
  if (m.type === 'invoice') {
    const paidAt = (m.invoice.status_transitions?.paid_at ?? m.invoice.created) * 1000;
    if (Date.now() - paidAt > 3 * 864e5) return 'skipped';
  }
  const [u] = await db.select({ email: schema.user.email, name: schema.user.name }).from(schema.user).where(eq(schema.user.id, userId));
  if (!u) return 'skipped';
  const content = billingEmailContent(m, u.name);
  if (!content) return 'skipped';
  const id = `billing:${userId}:${key}`;
  const now = new Date();
  const reserved = await db.insert(schema.notificationLog)
    .values({ id, userId, kind: `billing_${m.type}`, channel: 'email', status: 'sending', dedupeKey: key, data: {}, createdAt: now })
    .onConflictDoNothing().returning({ id: schema.notificationLog.id });
  if (!reserved.length) return 'duplicate';
  try {
    await sendEmail({ to: u.email, ...accountEmail(content) });
    await db.update(schema.notificationLog).set({ status: 'sent', sentAt: new Date() }).where(eq(schema.notificationLog.id, id));
    return 'sent';
  } catch (e) {
    await db.delete(schema.notificationLog).where(eq(schema.notificationLog.id, id)); // réessayé au prochain passage
    throw e;
  }
}
