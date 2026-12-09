/**
 * File d'envoi (table locale `outbox`, propre à l'appareil, jamais synchronisée).
 *
 * FORMAT D'UN E-MAIL EN FILE — à respecter par tout module qui en dépose (factures, tickets de caisse, suivi de commande) :
 *
 *   store.insert('outbox', { kind: 'email', status: 'pending', attempts: 0, payload: {
 *     template: 'invoice' | 'receipt' | 'reminder' | 'order',   // type journalisé côté serveur (email_log.kind)
 *     to: 'cliente@exemple.fr',
 *     subject: 'Votre facture F-A-2026-0007',
 *     title?: 'Votre facture',                // titre affiché dans l'e-mail (défaut : subject)
 *     paragraphs: ['Bonjour,', '…'],          // texte brut, échappé par le serveur
 *     replyTo?: 'atelier@exemple.fr',
 *     link?: { label: 'Voir la facture', url: 'https://…' },
 *     attachment?: { filename: 'F-A-2026-0007.pdf', contentBase64: '…' },   // PDF joint (≤ 4 Mo)
 *     ref?: { table: 'invoices' | 'posSales' | 'orders', id: '…' },          // effet après envoi (voir markDelivered)
 *   } })
 *
 * Accepté aussi (format « texte brut » de la caisse, src/lib/domain/pos.ts) :
 *   payload: { template: 'pos_receipt', posSaleId, to, subject, text }   → converti en `receipt` (une ligne = un paragraphe).
 *
 * Plus simple : `sendOrQueue(store, payload)` envoie tout de suite si l'appareil est en ligne, sinon met en file.
 * La file est vidée à la reconnexion (`startOutbox`) : POST /api/mail. Les entrées `publish` / `unpublish` ne sont pas
 * traitées ici (laissées en attente pour leur propre module).
 */
import type { LocalStore, Outbox } from '@orfesync/db-local';
import { markSent } from './invoices';
import { DEMO_BLOCKED, isDemo } from '@/lib/demo/mode';

export type MailTemplate = 'invoice' | 'receipt' | 'reminder' | 'order';
export interface MailPayload {
  template: MailTemplate;
  to: string;
  subject: string;
  title?: string;
  paragraphs: string[];
  replyTo?: string;
  link?: { label: string; url: string };
  attachment?: { filename: string; contentBase64: string };
  ref?: { table: 'invoices' | 'posSales' | 'orders'; id: string };
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

class PermanentError extends Error {}

/** Ramène les formats acceptés au `MailPayload` attendu par /api/mail. */
export function normalizePayload(raw: unknown): MailPayload {
  const p = (raw ?? {}) as Omit<Partial<MailPayload>, 'template'> & { template?: string; text?: string; posSaleId?: string };
  if (p.template === 'pos_receipt' || (!p.paragraphs && typeof p.text === 'string')) {
    return {
      template: p.template === 'pos_receipt' ? 'receipt' : ((p.template as MailTemplate) ?? 'receipt'),
      to: String(p.to ?? ''),
      subject: String(p.subject ?? 'Votre ticket'),
      ...(p.title ? { title: p.title } : {}),
      paragraphs: String(p.text ?? '').split('\n').map((l) => l.trim()).filter(Boolean),
      ...(p.replyTo ? { replyTo: p.replyTo } : {}),
      ...(p.posSaleId ? { ref: { table: 'posSales' as const, id: p.posSaleId } } : p.ref ? { ref: p.ref } : {}),
    };
  }
  return p as MailPayload;
}

async function post(payload: MailPayload): Promise<void> {
  if (isDemo()) throw new PermanentError(DEMO_BLOCKED);
  // Erreur réseau : `fetch` rejette, on réessaiera.
  const r = await fetch('/api/mail', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify(payload) });
  if (r.ok) return;
  const msg = ((await r.json().catch(() => ({}))) as { error?: string }).error ?? `Envoi refusé (${r.status})`;
  if (r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429) throw new PermanentError(msg);
  throw new Error(msg);
}

/** Effet local d'un envoi réussi : facture « envoyée », relance comptée, suivi de commande daté. */
async function markDelivered(store: LocalStore, p: MailPayload) {
  if (!p.ref) return;
  if (p.ref.table === 'invoices') await markSent(store, p.ref.id, p.template === 'reminder' ? 'reminder' : 'document');
  else if (p.ref.table === 'orders' && store.get('orders', p.ref.id)) await store.update('orders', p.ref.id, { trackingSentAt: new Date().toISOString() });
}

/** Envoie maintenant si possible, sinon met en file. */
export async function sendOrQueue(store: LocalStore, payload: MailPayload): Promise<'sent' | 'queued'> {
  if (!isEmail(payload.to)) throw new Error('Adresse e-mail invalide.');
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      await post(payload);
      await markDelivered(store, payload);
      return 'sent';
    } catch (e) {
      if (e instanceof PermanentError) throw e;
    }
  }
  await store.insert('outbox', { kind: 'email', payload, status: 'pending', attempts: 0 });
  return 'queued';
}

let flushing = false;
/** Vide la file (e-mails en attente). Renvoie le nombre d'envois réussis. */
export async function flushOutbox(store: LocalStore): Promise<number> {
  if (flushing || isDemo() || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  flushing = true;
  let sent = 0;
  try {
    const pending = store.all('outbox').filter((o: Outbox) => o.kind === 'email' && o.status === 'pending');
    for (const o of pending) {
      const p = normalizePayload(o.payload);
      try {
        await post(p);
        await store.update('outbox', o.id, { status: 'sent', attempts: o.attempts + 1, error: undefined });
        await markDelivered(store, p);
        sent++;
      } catch (e) {
        const permanent = e instanceof PermanentError || o.attempts + 1 >= 8;
        await store.update('outbox', o.id, { status: permanent ? 'error' : 'pending', attempts: o.attempts + 1, error: (e as Error).message });
        if (!permanent) break; // réseau ou serveur indisponible : on attend la prochaine reconnexion
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}

let started: LocalStore | null = null;
/** Branche le vidage de la file sur le retour en ligne (idempotent). */
export function startOutbox(store: LocalStore) {
  if (typeof window === 'undefined' || started === store) return;
  started = store;
  const run = () => void flushOutbox(store).catch(() => {});
  window.addEventListener('online', run);
  setTimeout(run, 1500);
}

/** Remet une entrée en erreur dans la file. */
export async function retryOutbox(store: LocalStore, id: string) {
  await store.update('outbox', id, { status: 'pending', attempts: 0, error: undefined });
  return flushOutbox(store);
}

/** Fichier → base64 (pièce jointe). */
export async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
