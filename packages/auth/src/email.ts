/** Envoi d'e-mails transactionnels (Resend). Sans clé : journalisé en console (dev). */
export async function sendEmail(opts: {
  to: string; subject: string; text: string; html?: string; replyTo?: string;
  /** En-têtes supplémentaires (ex. List-Unsubscribe, RFC 8058). */ headers?: Record<string, string>;
  /** Expéditeur (défaut : EMAIL_FROM). Ex. « Atelier via OrfèSync <…> » (workshopFrom). */ from?: string;
  /** Pièces jointes, contenu en base64. */ attachments?: { filename: string; content: string }[];
  /** Masque le destinataire dans le journal de développement (e-mails des ateliers à leurs clients). */ maskRecipient?: boolean;
}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    const att = (opts.attachments ?? []).map((a) => `\n[pièce jointe : ${a.filename}, ${Math.round((a.content.length * 3) / 4 / 1024)} Ko]`).join('');
    console.info(`[email:dev] ${opts.from ? `${opts.from} ` : ''}→ ${opts.maskRecipient ? '(destinataire masqué)' : opts.to}${opts.replyTo ? ` (réponse : ${opts.maskRecipient ? 'atelier' : opts.replyTo})` : ''}\n${opts.subject}\n${opts.text}${att}`);
    return { ok: true, dev: true };
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: opts.from ?? process.env.EMAIL_FROM ?? process.env.RESEND_FROM ?? 'OrfèSync <bonjour@orfesync.fr>', to: opts.to, subject: opts.subject, text: opts.text, html: opts.html, reply_to: opts.replyTo, headers: opts.headers, ...(opts.attachments?.length ? { attachments: opts.attachments } : {}) }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
  return { ok: true };
}

/**
 * Charte e-mail = charte de l'app et du site : fond blanc, angles droits (aucun border-radius),
 * grenat, Geist (repli système), bouton primaire en mono avec ombre décalée, filet grenat en tête.
 * Tables + styles inline pour la compatibilité (Gmail, Outlook, Apple Mail).
 */
const T = {
  ink: '#221a1a',
  muted: '#6b5f5c',
  line: '#ece4e0',
  soft: '#f8eff0',
  accent: '#8a2a35',
  strong: '#5e1a23',
  sans: "Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  mono: "'Geist Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** N'accepte que des liens http(s) dans les boutons. */
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? esc(u) : '#');

/** Logo au trait en tableau HTML (le SVG n'est pas affiché par Gmail/Outlook). */
const mark = `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
<td style="width:18px;height:18px;border:2px solid ${T.accent};border-radius:50%;text-align:center;vertical-align:middle;font-size:0;line-height:0"><span style="display:inline-block;width:5px;height:5px;background:${T.accent};transform:rotate(45deg)"></span></td>
<td style="padding-left:9px;font-family:${T.mono};font-size:14px;font-weight:500;letter-spacing:-0.2px;color:${T.accent}">OrfèSync</td>
</tr></table>`;


const para = (x: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${T.ink}">${esc(x)}</p>`;

/** Bouton primaire (mono, ombre décalée) + lien de secours. */
function button(cta: { label: string; url: string }, fallback = true) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px;border-collapse:collapse"><tr><td style="background:${T.accent};border:1px solid ${T.strong};box-shadow:3px 3px 0 -1px rgba(94,26,35,0.18)">
<a href="${safeUrl(cta.url)}" style="display:inline-block;padding:13px 22px;font-family:${T.mono};font-size:14px;font-weight:500;letter-spacing:-0.2px;color:#ffffff;text-decoration:none">${esc(cta.label)} &rarr;</a></td></tr></table>
${fallback ? `<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:${T.muted}">Le bouton ne fonctionne pas ? Copiez ce lien :<br><a href="${safeUrl(cta.url)}" style="color:${T.accent};word-break:break-all">${esc(cta.url)}</a></p>` : ''}`;
}

/** Coque commune : filet grenat, carte blanche, logo, pied de page. `inner` = HTML déjà échappé. `after` = bloc pleine largeur sous la carte. */
function layout(o: { title: string; preheader: string; inner: string; after?: string; footnote?: string; footLink?: { label: string; url: string } }) {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@500&display=swap" rel="stylesheet">
<style>a{color:${T.accent}}@media (max-width:620px){.card{padding:28px 22px!important}.h1{font-size:24px!important}.band{padding:26px 22px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;color:${T.ink};font-family:${T.sans};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#ffffff">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-collapse:collapse"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;border-collapse:collapse">
<tr><td style="height:3px;background:${T.accent};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td class="card" style="padding:36px 40px 32px;border:1px solid ${T.line};border-top:0;background:#ffffff">
${mark}
${o.inner}
</td></tr>
${o.after ?? ''}
<tr><td style="padding:18px 2px 0;font-size:12px;line-height:1.5;color:${T.muted}">
<span style="font-family:${T.mono};font-size:11px;letter-spacing:0.4px;text-transform:uppercase;color:${T.accent}">OrfèSync</span> &nbsp;·&nbsp; Le logiciel de l’atelier de bijouterie.${o.footnote ? `<br>${esc(o.footnote)}` : ''}${o.footLink ? ` <a href="${safeUrl(o.footLink.url)}" style="color:${T.muted};text-decoration:underline">${esc(o.footLink.label)}</a>` : ''}
</td></tr>
</table></td></tr></table>
</body></html>`;
}

export function emailHtml(title: string, paragraphs: string[], cta?: { label: string; url: string }, opts?: { preheader?: string; footnote?: string; /** Lien discret après la note de bas de page (désinscription). */ footLink?: { label: string; url: string } }) {
  const preheader = opts?.preheader ?? paragraphs.find((p) => !/^bonjour/i.test(p)) ?? title;
  const inner = `<h1 class="h1" style="margin:30px 0 16px;font-family:${T.sans};font-size:28px;line-height:1.1;font-weight:500;letter-spacing:-1px;color:${T.ink}">${esc(title)}</h1>
${paragraphs.filter(Boolean).map(para).join('\n')}
${cta ? button(cta) : ''}`;
  return layout({ title, preheader, inner, footnote: opts?.footnote, footLink: opts?.footLink });
}

/**
 * Accusé de réception d'une demande d'essai (site vitrine, /essai-gratuit).
 * Phase actuelle : pas de création de compte automatique — l'équipe recontacte la personne,
 * puis l'invitation part depuis l'admin (approbation de la demande).
 */
export function trialReceivedEmail(o: {
  firstName: string;
  lastName: string;
  city?: string | null;
  workshopLabel: string;
  siteUrl: string;
}) {
  const subject = `${o.firstName}, votre demande d’essai OrfèSync est bien reçue`;
  const hello = `Bonjour ${o.firstName},`;
  const intro = 'Merci pour votre intérêt ! Votre demande d’essai gratuit est bien arrivée chez nous.';
  const next = 'Nous ouvrons OrfèSync progressivement, atelier par atelier, pour accompagner chacun personnellement. Nous allons vous contacter très prochainement pour vous ouvrir votre accès.';
  const site = o.siteUrl.replace(/\/$/, '');
  const utm = (p: string) => `${site}${p}?utm_source=email&utm_medium=transactionnel&utm_campaign=essai-recu`;

  const step = (n: number, t: string, s: string, done = false) => `<tr>
<td style="width:34px;vertical-align:top;padding:12px 0"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td style="width:26px;height:26px;text-align:center;vertical-align:middle;font-family:${T.mono};font-size:12px;font-weight:500;${done ? `background:${T.accent};color:#ffffff` : `background:${T.soft};color:${T.strong}`}">${done ? '&#10003;' : n}</td></tr></table></td>
<td style="padding:12px 0 12px 6px;border-bottom:1px dashed ${T.line};font-size:14px;line-height:1.5;color:${T.ink}"><strong style="font-weight:600">${esc(t)}</strong><br><span style="color:${T.muted}">${esc(s)}</span></td>
</tr>`;

  const recapRow = (k: string, v: string, first = false) => `<tr><td style="width:92px;padding:${first ? 0 : 8}px 12px 0 0;font-family:${T.mono};font-size:11px;line-height:22px;letter-spacing:0.4px;text-transform:uppercase;color:${T.accent};white-space:nowrap;vertical-align:middle">${esc(k)}</td><td style="padding:${first ? 0 : 8}px 0 0;font-size:14px;line-height:22px;color:${T.strong};vertical-align:middle">${esc(v)}</td></tr>`;

  const inner = `<p style="margin:30px 0 10px;font-family:${T.mono};font-size:11px;letter-spacing:0.6px;text-transform:uppercase;color:${T.accent}">Demande reçue</p>
<h1 class="h1" style="margin:0 0 20px;font-family:${T.sans};font-size:28px;line-height:1.12;font-weight:500;letter-spacing:-1px;color:${T.ink}">C’est noté, on s’occupe de vous.</h1>
${para(hello)}
${para(intro)}
${para(next)}
<p style="margin:24px 0 2px;font-family:${T.mono};font-size:11px;letter-spacing:0.6px;text-transform:uppercase;color:${T.muted}">Et maintenant ?</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">
${step(1, 'Demande enregistrée', 'Votre demande est dans notre liste, rien d’autre à faire.', true)}
${step(2, 'Nous vous contactons', 'Très prochainement, à cette adresse e-mail.')}
${step(3, 'Votre invitation personnelle', 'Un lien pour créer votre compte et configurer votre atelier.')}
${step(4, '30 jours pour tout essayer', 'Toutes les fonctionnalités, sans carte bancaire.')}
</table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 4px;border-collapse:collapse;width:100%"><tr>
<td style="background:${T.soft};border-left:3px solid ${T.accent};padding:16px 20px">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
${recapRow('Nom', `${o.firstName} ${o.lastName}`, true)}
${recapRow('Atelier', o.workshopLabel)}
${o.city ? recapRow('Ville', o.city) : ''}
</table></td></tr></table>
<p style="margin:12px 0 0;font-size:13px;line-height:1.55;color:${T.muted}">Une question, une précision sur votre organisation actuelle ? Répondez simplement à cet e-mail, nous le lisons.</p>
${button({ label: 'Découvrir les fonctionnalités', url: utm('/fonctionnalites') }, false)}`;

  const text = [
    hello, intro, next,
    'Et maintenant ?\n1. Demande enregistrée — rien d’autre à faire.\n2. Nous vous contactons très prochainement, à cette adresse.\n3. Vous recevez votre invitation personnelle pour créer votre compte.\n4. 30 jours pour tout essayer, sans carte bancaire.',
    `Votre demande : ${o.firstName} ${o.lastName} · ${o.workshopLabel}${o.city ? ` · ${o.city}` : ''}`,
    'Une question ? Répondez simplement à cet e-mail.',
    `Découvrir les fonctionnalités : ${utm('/fonctionnalites')}`,
    '— L’équipe OrfèSync',
  ].join('\n\n');

  return {
    subject,
    text,
    html: layout({
      title: subject,
      preheader: 'Votre demande est enregistrée : nous vous contactons très prochainement pour ouvrir votre accès.',
      inner,
      footnote: 'Vous recevez cet e-mail parce que vous avez demandé un essai gratuit sur orfesync.fr. Si ce n’est pas vous, ignorez-le : aucun compte n’a été créé.',
    }),
  };
}

// ---------------------------------------------------------------- E-mails d'abonnement (reçu, confirmation, fin)
export interface AccountEmail {
  subject: string;
  /** Petit libellé mono au-dessus du titre (« Reçu », « Abonnement »…). */
  eyebrow: string;
  title: string;
  preheader: string;
  paragraphs: string[];
  /** Récapitulatif (libellé → valeur). La ligne `total` est mise en avant. */
  rows?: { k: string; v: string; total?: boolean }[];
  cta?: { label: string; url: string };
  /** Lien secondaire discret sous le bouton. */
  link?: { label: string; url: string };
  /** Paragraphes après le récapitulatif. */
  after?: string[];
}

/** E-mail d'abonnement : même charte que les autres, avec un récapitulatif façon reçu. Toujours envoyé (non désinscriptible). */
export function accountEmail(o: AccountEmail) {
  const row = (r: { k: string; v: string; total?: boolean }, i: number) => r.total
    ? `<tr><td style="padding:14px 0 0;border-top:1px solid ${T.line};font-size:14px;font-weight:600;color:${T.ink}">${esc(r.k)}</td><td style="padding:14px 0 0;border-top:1px solid ${T.line};text-align:right;font-family:${T.sans};font-size:20px;font-weight:600;letter-spacing:-0.4px;color:${T.ink};white-space:nowrap">${esc(r.v)}</td></tr>`
    : `<tr><td style="padding:${i ? 9 : 0}px 16px 0 0;font-family:${T.mono};font-size:11px;line-height:20px;letter-spacing:0.4px;text-transform:uppercase;color:${T.accent};white-space:nowrap;vertical-align:top">${esc(r.k)}</td><td style="padding:${i ? 9 : 0}px 0 0;text-align:right;font-size:14px;line-height:20px;color:${T.strong};vertical-align:top">${esc(r.v)}</td></tr>`;
  const rows = o.rows?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;border-collapse:collapse;width:100%"><tr><td style="background:${T.soft};border-left:3px solid ${T.accent};padding:18px 20px">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${o.rows.map(row).join('')}</table></td></tr></table>`
    : '';
  const inner = `<p style="margin:30px 0 10px;font-family:${T.mono};font-size:11px;letter-spacing:0.6px;text-transform:uppercase;color:${T.accent}">${esc(o.eyebrow)}</p>
<h1 class="h1" style="margin:0 0 20px;font-family:${T.sans};font-size:28px;line-height:1.12;font-weight:500;letter-spacing:-1px;color:${T.ink}">${esc(o.title)}</h1>
${o.paragraphs.filter(Boolean).map(para).join('\n')}
${rows}
${(o.after ?? []).filter(Boolean).map((x) => `<p style="margin:14px 0 0;font-size:13.5px;line-height:1.6;color:${T.muted}">${esc(x)}</p>`).join('\n')}
${o.cta ? button(o.cta, false) : ''}
${o.link ? `<p style="margin:14px 0 0;font-size:13px;line-height:1.5"><a href="${safeUrl(o.link.url)}" style="color:${T.accent}">${esc(o.link.label)}</a></p>` : ''}`;
  const text = [
    ...o.paragraphs,
    ...(o.rows ?? []).map((r) => `${r.k} : ${r.v}`),
    ...(o.after ?? []),
    o.cta ? `${o.cta.label} : ${o.cta.url}` : '',
    o.link ? `${o.link.label} : ${o.link.url}` : '',
    '— L’équipe OrfèSync',
  ].filter(Boolean).join('\n\n');
  return {
    subject: o.subject,
    text,
    html: layout({ title: o.subject, preheader: o.preheader, inner, footnote: 'E-mail lié à votre abonnement : il est toujours envoyé. Une question ? Répondez simplement à cet e-mail.' }),
  };
}

// ---------------------------------------------------------------- E-mails envoyés AU NOM DE L'ATELIER (docs/9_PROPAGATION.md §4)
export interface WorkshopEmail {
  workshop: { name: string; /** #rrggbb, sinon grenat. */ accent?: string | null; /** Logo hébergé (https), à la place du monogramme. */ logoUrl?: string };
  /** Mosaïque de photos (https, 6 au plus) sous le titre, chacune liée au bouton principal. */
  gallery?: string[];
  /** Encadré secondaire (accès gestion du dépôt) : texte, 2ᵉ bouton, QR hébergé facultatif. */
  secondary?: { title: string; text: string; label: string; url: string; qrUrl?: string; note?: string };
  subject: string;
  /** Petit libellé mono au-dessus du titre (« Bon de dépôt », « Facture »…). */
  eyebrow?: string;
  title: string;
  paragraphs: string[];
  /** Récapitulatif (libellé → valeur). La ligne `total` est mise en avant. */
  rows?: { k: string; v: string; total?: boolean }[];
  cta?: { label: string; url: string };
  /** client : simple signature ; pro (boutique) : encadré d'invitation en plus. */
  audience: 'client' | 'pro';
  /** « Propulsé par OrfèSync » (réglage de l'atelier, défaut : oui). L'invitation pro suit le même réglage. */
  poweredBy: boolean;
  /** Lien parrainé (ajouté par le serveur, jamais fourni par l'app). */
  referralUrl?: string;
  /** Lien parrainé vers la page « boutiques » (encadré pro). */
  shopsUrl?: string;
  /** Mention « pièce jointe » sous le récapitulatif. */
  attachmentName?: string;
  /** Les réponses arrivent à l'atelier (reply-to renseigné). */
  replyable?: boolean;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;
/** Couleur d'accent validée ; trop claire (illisible sur blanc) → grenat. */
export function safeAccent(c?: string | null): string {
  if (!c || !HEX_RE.test(c)) return T.accent;
  const n = parseInt(c.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? T.accent : c.toLowerCase();
}

/** Initiales d'un nom d'atelier (« Atelier des Lices » → « AL »). */
export function initials(name: string): string {
  const w = name.normalize('NFC').split(/[\s'’\-]+/).filter((x) => x && !/^(de|des|du|la|le|les|l|d|et|&)$/i.test(x));
  return (w.length >= 2 ? w[0]![0]! + w[1]![0]! : (w[0] ?? '?').slice(0, 2)).toUpperCase();
}

/** Nom d'affichage de l'expéditeur : « {Atelier} via OrfèSync <adresse de EMAIL_FROM> ». */
export function workshopFrom(name: string, base = process.env.EMAIL_FROM ?? process.env.RESEND_FROM ?? 'OrfèSync <bonjour@orfesync.fr>'): string {
  const addr = base.match(/<([^>]+)>/)?.[1] ?? base.trim();
  const display = `${name} via OrfèSync`.replace(/["\\<>\r\n]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90);
  return `"${display}" <${addr}>`;
}

export function workshopEmail(o: WorkshopEmail) {
  const A = safeAccent(o.workshop.accent);
  const name = o.workshop.name.trim() || 'Atelier';
  const row = (r: { k: string; v: string; total?: boolean }, i: number) => r.total
    ? `<tr><td style="padding:14px 0 0;border-top:1px solid ${T.line};font-size:14px;font-weight:600;color:${T.ink}">${esc(r.k)}</td><td style="padding:14px 0 0;border-top:1px solid ${T.line};text-align:right;font-size:20px;font-weight:600;letter-spacing:-0.4px;color:${T.ink};white-space:nowrap">${esc(r.v)}</td></tr>`
    : `<tr><td style="padding:${i ? 9 : 0}px 16px 0 0;font-family:${T.mono};font-size:11px;line-height:20px;letter-spacing:0.4px;text-transform:uppercase;color:${A};white-space:nowrap;vertical-align:top">${esc(r.k)}</td><td style="padding:${i ? 9 : 0}px 0 0;text-align:right;font-size:14px;line-height:20px;color:${T.ink};vertical-align:top">${esc(r.v)}</td></tr>`;
  const rows = o.rows?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;border-collapse:collapse;width:100%"><tr><td style="background:${T.soft};border-left:3px solid ${A};padding:18px 20px">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${o.rows.map(row).join('')}</table></td></tr></table>`
    : '';
  // En-tête : logo de l'atelier (s'il est hébergé) ou monogramme carré (initiales), + nom, en couleur d'accent.
  const logo = o.workshop.logoUrl && /^https:\/\//.test(o.workshop.logoUrl) ? o.workshop.logoUrl : undefined;
  const head = logo
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
<td style="vertical-align:middle"><img src="${safeUrl(logo)}" alt="${esc(name)}" height="52" style="display:block;height:52px;width:auto;max-width:200px;border:0"></td>
<td style="padding-left:14px;font-family:${T.sans};font-size:16px;font-weight:600;letter-spacing:-0.3px;color:${T.ink};vertical-align:middle">${esc(name)}</td>
</tr></table>`
    : `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
<td style="width:34px;height:34px;background:${A};text-align:center;vertical-align:middle;font-family:${T.mono};font-size:13px;font-weight:500;letter-spacing:0.5px;color:#ffffff">${esc(initials(name))}</td>
<td style="padding-left:12px;font-family:${T.sans};font-size:16px;font-weight:600;letter-spacing:-0.3px;color:${T.ink}">${esc(name)}</td>
</tr></table>`;
  const btn = o.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:22px;border-collapse:collapse"><tr><td style="background:${A};border:1px solid ${A};box-shadow:3px 3px 0 -1px rgba(34,26,26,0.16)">
<a href="${safeUrl(o.cta.url)}" style="display:inline-block;padding:13px 22px;font-family:${T.mono};font-size:14px;font-weight:500;letter-spacing:-0.2px;color:#ffffff;text-decoration:none">${esc(o.cta.label)} &rarr;</a></td></tr></table>
<p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:${T.muted}">Le bouton ne fonctionne pas ? Copiez ce lien :<br><a href="${safeUrl(o.cta.url)}" style="color:${A};word-break:break-all">${esc(o.cta.url)}</a></p>`
    : '';
  const pics = (o.gallery ?? []).filter((u) => /^https:\/\//.test(u)).slice(0, 6);
  const cols = pics.length >= 6 || pics.length === 3 ? 3 : 2;
  const shown = pics.slice(0, pics.length >= 6 ? 6 : pics.length >= 4 ? 4 : pics.length >= 3 ? 3 : pics.length);
  const cell = (u: string) => `<td width="${Math.floor(100 / cols)}%" style="padding:3px"><a href="${safeUrl(o.cta?.url ?? u)}"><img src="${safeUrl(u)}" alt="" width="100%" style="display:block;width:100%;height:auto;border:0;background:${T.soft}"></a></td>`;
  const gallery = shown.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px -3px 4px;border-collapse:collapse;width:calc(100% + 6px);table-layout:fixed">${Array.from({ length: Math.ceil(shown.length / cols) }, (_, r) => `<tr>${shown.slice(r * cols, r * cols + cols).map(cell).join('')}</tr>`).join('')}</table>`
    : '';
  const sec = o.secondary;
  const secondary = sec
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;border-collapse:collapse;width:100%"><tr><td style="border:1px solid ${T.line};padding:20px 22px">
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>
<td style="vertical-align:top">
<p style="margin:0 0 6px;font-family:${T.mono};font-size:11px;letter-spacing:0.6px;text-transform:uppercase;color:${A}">${esc(sec.title)}</p>
<p style="margin:0;font-size:14px;line-height:1.6;color:${T.ink}">${esc(sec.text)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px;border-collapse:collapse"><tr><td style="border:1px solid ${A}"><a href="${safeUrl(sec.url)}" style="display:inline-block;padding:10px 18px;font-family:${T.mono};font-size:13px;font-weight:500;color:${A};text-decoration:none">${esc(sec.label)} &rarr;</a></td></tr></table>
${sec.note ? `<p style="margin:10px 0 0;font-size:12px;line-height:1.5;color:${T.muted}">${esc(sec.note)}</p>` : ''}
</td>
${sec.qrUrl && /^https?:\/\//.test(sec.qrUrl) ? `<td width="112" style="width:112px;padding-left:16px;vertical-align:top;text-align:center"><img src="${safeUrl(sec.qrUrl)}" alt="QR code de la gestion du dépôt" width="104" height="104" style="display:block;width:104px;height:104px;border:0"><p style="margin:6px 0 0;font-size:11px;line-height:1.3;color:${T.muted}">À scanner avec le téléphone de la boutique</p></td>` : ''}
</tr></table>
</td></tr></table>`
    : '';
  const inner = `${head}
${o.eyebrow ? `<p style="margin:30px 0 10px;font-family:${T.mono};font-size:11px;letter-spacing:0.6px;text-transform:uppercase;color:${A}">${esc(o.eyebrow)}</p>` : '<div style="height:30px"></div>'}
<h1 class="h1" style="margin:0 0 20px;font-family:${T.sans};font-size:26px;line-height:1.15;font-weight:500;letter-spacing:-0.8px;color:${T.ink}">${esc(o.title)}</h1>
${o.paragraphs.filter(Boolean).map((x) => para(x).replace(/\n/g, '<br>')).join('\n')}
${gallery}
${rows}
${o.attachmentName ? `<p style="margin:12px 0 0;font-family:${T.mono};font-size:12px;color:${T.muted}">&#128206; ${esc(o.attachmentName)}</p>` : ''}
${btn}
${secondary}`;

  // Invitation pro (boutiques, bijoutiers) : bandeau « Propulsé par OrfèSync » aux couleurs OrfèSync, sous la carte de l'atelier.
  const invite = o.poweredBy && o.audience === 'pro' && o.referralUrl
    ? `<tr><td style="padding:16px 0 0"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><td class="band" style="background:${T.soft};border-left:3px solid ${T.accent};padding:20px 22px">
<p style="margin:0 0 10px;font-family:${T.mono};font-size:10.5px;letter-spacing:0.6px;text-transform:uppercase;color:${T.strong}">Propulsé par</p>
${mark}
<p style="margin:12px 0 0;font-size:13.5px;line-height:1.6;color:${T.ink}"><strong style="font-weight:600">${esc(name)} gère ses pièces, ses dépôts et ses factures avec OrfèSync</strong>, le logiciel des créatrices et créateurs de bijoux.</p>
<p style="margin:8px 0 0;font-size:13px;line-height:1.6;color:${T.muted}">Vous êtes créatrice ou créateur ? 30 jours d’essai, + 1 mois offert avec ce lien. Vous êtes boutique ? Demandez à vos autres créateurs le même catalogue : leurs pièces en photos, leurs prix, et vos ventes déclarées d’un geste.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:14px;border-collapse:collapse"><tr><td style="background:${T.accent};border:1px solid ${T.strong}"><a href="${safeUrl(o.referralUrl)}" style="display:inline-block;padding:9px 16px;font-family:${T.mono};font-size:13px;font-weight:500;color:#ffffff;text-decoration:none">Découvrir OrfèSync &rarr;</a></td>${o.shopsUrl ? `<td style="padding-left:14px;font-size:13px"><a href="${safeUrl(o.shopsUrl)}" style="color:${T.accent}">Pour les boutiques</a></td>` : ''}</tr></table>
</td></tr></table></td></tr>`
    : '';
  const markSmall = `<span style="display:inline-block;width:9px;height:9px;border:1.5px solid ${T.accent};border-radius:50%;vertical-align:-1px"></span>`;
  const foot = o.poweredBy
    ? `<span style="font-size:12px;color:${T.muted}">Propulsé par ${markSmall} ${o.referralUrl ? `<a href="${safeUrl(o.referralUrl)}" style="font-family:${T.mono};font-weight:500;color:${T.accent};text-decoration:none">OrfèSync</a>` : `<span style="font-family:${T.mono};font-weight:500;color:${T.accent}">OrfèSync</span>`}</span>`
    : '';
  const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(o.subject)}</title>
<style>a{color:${A}}@media (max-width:620px){.card{padding:28px 22px!important}.h1{font-size:23px!important}.band{padding:16px 18px!important}}</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;color:${T.ink};font-family:${T.sans};-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#ffffff">${esc(o.paragraphs.find((p) => !/^bonjour/i.test(p)) ?? o.title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-collapse:collapse"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;border-collapse:collapse">
<tr><td style="height:3px;background:${A};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td class="card" style="padding:32px 40px 32px;border:1px solid ${T.line};border-top:0;background:#ffffff">
${inner}
</td></tr>
${invite}
<tr><td style="padding:16px 2px 0;font-size:12px;line-height:1.5;color:${T.muted}">${o.replyable ? `Une question ? Répondez simplement à cet e-mail : il arrive directement chez ${esc(name)}.` : `E-mail envoyé par ${esc(name)}.`}${foot ? `<br>${foot}` : ''}</td></tr>
</table></td></tr></table>
</body></html>`;
  const text = [
    name,
    ...o.paragraphs,
    ...(o.rows ?? []).map((r) => `${r.k} : ${r.v}`),
    o.attachmentName ? `Pièce jointe : ${o.attachmentName}` : '',
    o.cta ? `${o.cta.label} : ${o.cta.url}` : '',
    sec ? `${sec.title} — ${sec.text}\n${sec.label} : ${sec.url}${sec.note ? `\n${sec.note}` : ''}` : '',
    o.poweredBy && o.audience === 'pro' && o.referralUrl
      ? `—\n${name} gère ses dépôts avec OrfèSync. Vous êtes créatrice ou créateur ? Essayez-le 30 jours, + 1 mois offert avec ce lien : ${o.referralUrl}\nVous êtes boutique ? Demandez à vos autres créateurs le même catalogue : leurs pièces en photos, leurs prix, et vos ventes déclarées d’un geste.`
      : '',
    o.poweredBy ? `Propulsé par OrfèSync${o.referralUrl && o.audience === 'client' ? ` — ${o.referralUrl}` : ''}` : '',
  ].filter(Boolean).join('\n\n');
  return { subject: o.subject, text, html };
}
