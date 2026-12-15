import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, gt, sql } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { workshopEmail, workshopFrom } from '@orfesync/auth/email';
import { sendEmail } from '@/server/email';
import { getSessionUserId } from '@/server/auth-session';
import { codeFor, refLink } from '@/server/referral';
import { appOrigins, publicOrigin } from '@/server/public-origin';

export const dynamic = 'force-dynamic';

/**
 * E-mails métier envoyés AU NOM DE L'ATELIER (docs/9_PROPAGATION.md §4) : facture / devis / avoir (PDF joint), relance,
 * ticket de caisse, suivi de commande, bon de dépôt, rappel d'échéance et relevé de dépôt (boutique), certificat.
 * Le contenu (texte, PDF) est produit sur l'appareil ; le serveur le met en page (workshopEmail), ajoute LUI-MÊME le lien
 * parrainé de l'atelier connecté, l'envoie (Resend) et ne garde qu'une trace minimale dans `email_log` : type, statut,
 * empreinte du destinataire (jamais l'adresse ni le contenu).
 * Format de la requête = `MailPayload` (src/lib/domain/outbox.ts).
 */
type Template = 'invoice' | 'receipt' | 'reminder' | 'order' | 'consignment' | 'consignment_catalog' | 'consignment_reminder' | 'consignment_statement' | 'stand_statement' | 'certificate';
/** Par type : destinataire par défaut, libellé au-dessus du titre, surface (utm_source du lien parrainé). */
const TEMPLATES: Record<Template, { audience: 'client' | 'pro'; eyebrow: string; source: string }> = {
  invoice: { audience: 'client', eyebrow: 'Document', source: 'facture' },
  receipt: { audience: 'client', eyebrow: 'Ticket', source: 'ticket' },
  reminder: { audience: 'client', eyebrow: 'Rappel de paiement', source: 'relance' },
  order: { audience: 'client', eyebrow: 'Suivi de commande', source: 'commande' },
  consignment: { audience: 'pro', eyebrow: 'Bon de dépôt', source: 'bon-de-depot' },
  consignment_catalog: { audience: 'pro', eyebrow: 'Pièces en dépôt', source: 'catalogue' },
  consignment_reminder: { audience: 'pro', eyebrow: 'Échéance du dépôt', source: 'rappel-depot' },
  consignment_statement: { audience: 'pro', eyebrow: 'Relevé de dépôt', source: 'releve-depot' },
  stand_statement: { audience: 'pro', eyebrow: 'Relevé de stand partagé', source: 'releve-stand' },
  certificate: { audience: 'client', eyebrow: 'Certificat d’authenticité', source: 'certificat' },
};
const isTemplate = (t: string): t is Template => Object.hasOwn(TEMPLATES, t);
const MAX_PER_DAY = 300;
const MAX_ATTACHMENT_BASE64 = 5_600_000; // ≈ 4 Mo
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const line = (v: unknown, max: number) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, max);

type Body = {
  template?: string;
  to?: string;
  subject?: string;
  title?: string;
  eyebrow?: string;
  paragraphs?: unknown;
  rows?: unknown;
  audience?: string;
  brand?: { name?: unknown; accent?: unknown; poweredBy?: unknown };
  replyTo?: string;
  link?: { label?: string; url?: string };
  attachment?: { filename?: string; contentBase64?: string };
  catalog?: { logoUrl?: unknown; gallery?: unknown; manageUrl?: unknown };
};

/** Catalogue de dépôt : au plus 1 envoi par 10 min et 5 par jour au même destinataire. */
const CATALOG_GAP_MS = 10 * 60_000;
const CATALOG_PER_DAY = 5;

/** Adresse de l'app elle-même, sur un chemin attendu (photos publiées, pages publiées) ; sinon rien. */
function ownUrl(u: unknown, path: RegExp): string | undefined {
  if (typeof u !== 'string' || u.length > 500) return undefined;
  try {
    const url = new URL(u);
    const origins = appOrigins();
    const okOrigin = origins.includes(url.origin) || (process.env.NODE_ENV === 'development' && /^http:\/\/localhost(:\d+)?$/.test(url.origin));
    return okOrigin && path.test(url.pathname) && !url.search ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function toHash(to: string) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${process.env.BETTER_AUTH_SECRET ?? ''}:${to.trim().toLowerCase()}`)));
  return Buffer.from(d).toString('hex');
}

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId(req);
  if (!userId) return NextResponse.json({ error: 'Session expirée : reconnectez-vous.' }, { status: 401 });

  const b = (await req.json().catch(() => ({}))) as Body;
  const template = String(b.template ?? '');
  const to = String(b.to ?? '').trim();
  const subject = line(b.subject, 200);
  const title = line(b.title ?? subject, 200);
  const paragraphs = Array.isArray(b.paragraphs) ? b.paragraphs.filter((p): p is string => typeof p === 'string').map((p) => p.slice(0, 4000)).slice(0, 30) : [];
  const replyTo = b.replyTo && EMAIL_RE.test(b.replyTo.trim()) ? b.replyTo.trim() : undefined;
  // https seulement (http accepté en développement : portail servi par localhost)
  const link = b.link?.url && (process.env.NODE_ENV === 'development' ? /^https?:\/\//i : /^https:\/\//i).test(b.link.url) && b.link.url.length < 500 ? { label: line(b.link.label ?? 'Ouvrir', 60) || 'Ouvrir', url: b.link.url } : undefined;

  if (!isTemplate(template)) return NextResponse.json({ error: 'Type d’e-mail inconnu.' }, { status: 400 });
  if (!EMAIL_RE.test(to) || to.length > 254) return NextResponse.json({ error: 'Adresse e-mail invalide.' }, { status: 400 });
  if (!subject || !paragraphs.length) return NextResponse.json({ error: 'Objet ou message manquant.' }, { status: 400 });
  const def = TEMPLATES[template];
  const rows = Array.isArray(b.rows)
    ? b.rows
        .filter((r): r is { k: unknown; v: unknown; total?: unknown } => !!r && typeof r === 'object')
        .map((r) => ({ k: line(r.k, 40), v: line(r.v, 120), ...(r.total === true ? { total: true } : {}) }))
        .filter((r) => r.k && r.v)
        .slice(0, 12)
    : [];
  const eyebrow = line(b.eyebrow, 40) || def.eyebrow;
  const audience: 'client' | 'pro' = b.audience === 'pro' || b.audience === 'client' ? b.audience : def.audience;
  const brandName = line(b.brand?.name, 80) || 'Atelier';
  const accent = typeof b.brand?.accent === 'string' && /^#[0-9a-f]{6}$/i.test(b.brand.accent) ? b.brand.accent : undefined;
  // Catalogue de dépôt : page hébergée par OrfèSync, mention toujours présente (docs/15_CATALOGUE_DEPOT.md §4.7).
  const poweredBy = template === 'consignment_catalog' || b.brand?.poweredBy !== false;
  const catalog = template === 'consignment_catalog' && b.catalog
    ? {
        logoUrl: ownUrl(b.catalog.logoUrl, /^\/api\/p\/[a-f0-9]{64}\.jpg$/),
        gallery: (Array.isArray(b.catalog.gallery) ? b.catalog.gallery : []).map((u) => ownUrl(u, /^\/api\/p\/[a-f0-9]{64}\.jpg$/)).filter((u): u is string => !!u).slice(0, 6),
        manageUrl: ownUrl(b.catalog.manageUrl, /^\/depot\/[\w-]{20,100}$/),
      }
    : undefined;
  if (template === 'consignment_catalog' && (!link || !ownUrl(link.url, /^\/c\/[\w-]{20,100}$/))) return NextResponse.json({ error: 'Lien du catalogue invalide : publiez-le d’abord.' }, { status: 400 });

  let attachment: { filename: string; content: string } | undefined;
  if (b.attachment) {
    const filename = String(b.attachment.filename ?? '').replace(/[^\w.\- ]/g, '').slice(0, 100);
    const content = String(b.attachment.contentBase64 ?? '');
    if (!/\.pdf$/i.test(filename) || !content || !/^[A-Za-z0-9+/=]+$/.test(content)) return NextResponse.json({ error: 'Pièce jointe invalide (PDF attendu).' }, { status: 400 });
    if (content.length > MAX_ATTACHMENT_BASE64) return NextResponse.json({ error: 'Pièce jointe trop lourde (4 Mo au plus).' }, { status: 413 });
    attachment = { filename, content };
  }

  const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
  if (db) {
    const [count] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.emailLog)
      .where(and(eq(schema.emailLog.userId, userId), gt(schema.emailLog.at, new Date(Date.now() - 864e5))));
    if ((count?.n ?? 0) >= MAX_PER_DAY) return NextResponse.json({ error: 'Beaucoup d’e-mails envoyés aujourd’hui : réessayez demain ou écrivez-nous.' }, { status: 429 });
    if (template === 'consignment_catalog') {
      const recent = await db
        .select({ at: schema.emailLog.at })
        .from(schema.emailLog)
        .where(and(eq(schema.emailLog.userId, userId), eq(schema.emailLog.kind, template), eq(schema.emailLog.toHash, await toHash(to)), eq(schema.emailLog.status, 'sent'), gt(schema.emailLog.at, new Date(Date.now() - 864e5))));
      if (recent.length >= CATALOG_PER_DAY) return NextResponse.json({ error: 'Catalogue déjà envoyé 5 fois aujourd’hui à cette adresse : réessayez demain.' }, { status: 429 });
      if (recent.some((r) => Date.now() - r.at.getTime() < CATALOG_GAP_MS)) return NextResponse.json({ error: 'Catalogue envoyé il y a moins de 10 minutes à cette adresse : patientez un peu.' }, { status: 429 });
    }
  }

  // Lien parrainé : code de l'utilisateur CONNECTÉ, calculé ici (jamais fourni par l'app).
  const code = poweredBy && db ? await codeFor(db, userId, brandName) : null;
  const manageToken = catalog?.manageUrl?.split('/depot/')[1];
  const mail = workshopEmail({
    workshop: { name: brandName, accent, ...(catalog?.logoUrl ? { logoUrl: catalog.logoUrl } : {}) },
    ...(catalog?.gallery.length ? { gallery: catalog.gallery } : {}),
    ...(catalog?.manageUrl
      ? {
          secondary: {
            title: 'Gestion du dépôt',
            text: 'Pour indiquer une vente d’un geste, suivre l’échéance et imprimer votre fiche d’accès à garder près de la caisse.',
            label: 'Gérer le dépôt',
            url: catalog.manageUrl,
            qrUrl: `${publicOrigin(req)}/api/qr/${manageToken}.png`,
            note: 'Lien personnel, réservé à la boutique : merci de ne pas le transférer.',
          },
        }
      : {}),
    subject,
    eyebrow,
    title,
    paragraphs,
    rows,
    ...(link ? { cta: link } : {}),
    audience,
    poweredBy,
    ...(poweredBy ? { referralUrl: refLink(code, def.source), shopsUrl: refLink(code, def.source, '/boutiques') } : {}),
    ...(attachment ? { attachmentName: attachment.filename } : {}),
    replyable: !!replyTo,
  });
  let status: 'sent' | 'failed' = 'sent';
  try {
    await sendEmail({
      to,
      subject,
      text: mail.text,
      html: mail.html,
      from: workshopFrom(brandName),
      maskRecipient: true,
      ...(replyTo ? { replyTo } : {}),
      ...(attachment ? { attachments: [attachment] } : {}),
    });
  } catch (e) {
    status = 'failed';
    console.error('[mail]', template, (e as Error).message);
  }

  if (db) {
    await db
      .insert(schema.emailLog)
      .values({ id: crypto.randomUUID(), userId, kind: template, toHash: await toHash(to), status })
      .catch((e: unknown) => console.error('[mail] email_log', (e as Error).message));
  }
  if (status === 'failed') return NextResponse.json({ error: 'L’envoi a échoué, il sera retenté.' }, { status: 502 });
  return NextResponse.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
}
